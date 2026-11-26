import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { z } from 'zod';

import { UpstreamParseError } from '../errors.js';
import { realSleep, systemClock, type Clock, type Sleep } from '../http/timing.js';

/**
 * The ECEPP account mails its MFA token to a duck.com mask that forwards to a
 * Gmail mailbox. Gmail is read over IMAP with an app password (the account
 * password cannot sign in to IMAP); duck.com itself offers no mailbox access.
 */
export const ebrdOtpConfigSchema = z.object({
  user: z.email(),
  appPassword: z.string().min(1),
  host: z.string().min(1).default('imap.gmail.com'),
  port: z.number().int().positive().default(993),
});
export type EbrdOtpConfig = z.input<typeof ebrdOtpConfigSchema>;

/**
 * Resolves the six-digit token CAS emailed for a challenge started at `since`.
 * `exclude` is the previous attempt's code: its email can fall inside the clock
 * skew window, and a spent code must never be submitted again.
 */
export type EbrdOtpProvider = (
  since: Date,
  signal?: AbortSignal,
  exclude?: string,
) => Promise<string>;

/**
 * The token email usually lands within seconds, but the duck.com→Gmail forward
 * was observed delayed by ten minutes under load; five covers most of that.
 */
const ARRIVAL_TIMEOUT_MS = 300_000;
const POLL_GAP_MS = 5_000;
/** Gmail stamps arrival with its own clock; a minute of drift must not hide the email. */
const CLOCK_SKEW_MS = 60_000;

/** "Your MFA verification code is 144179." — the only six digits the email carries. */
export function eceppOtpCode(text: string): string | null {
  return /\bcode is\s+(\d{6})\b/iu.exec(text)?.[1] ?? null;
}

export function isEceppOtpMessage(subject: string, from: string): boolean {
  return /login token requested/iu.test(subject) && /ecepp/iu.test(from);
}

/** The newest token that arrived at or after `since` (minus clock skew), or null. */
export function latestEceppOtp(
  candidates: readonly { readonly date: Date; readonly code: string }[],
  since: Date,
): string | null {
  const fresh = candidates
    .filter((candidate) => candidate.date.getTime() >= since.getTime() - CLOCK_SKEW_MS)
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  return fresh[0]?.code ?? null;
}

export function ebrdOtpFromMailbox(
  config: EbrdOtpConfig,
  timing: { readonly sleep?: Sleep; readonly clock?: Clock } = {},
): EbrdOtpProvider {
  const validated = ebrdOtpConfigSchema.parse(config);
  const sleep = timing.sleep ?? realSleep;
  const clock = timing.clock ?? systemClock;
  return async (since, signal, exclude) => {
    const deadline = clock().getTime() + ARRIVAL_TIMEOUT_MS;
    const client = new ImapFlow({
      host: validated.host,
      port: validated.port,
      secure: true,
      auth: { user: validated.user, pass: validated.appPassword },
      logger: false,
    });
    // ImapFlow reports connection loss as an emitted event; the awaited call rejects too.
    client.on('error', () => undefined);
    try {
      try {
        await client.connect();
      } catch {
        throw new UpstreamParseError('ebrd', 'login', 'OTP mailbox sign-in failed');
      }
      for (;;) {
        signal?.throwIfAborted();
        const now = clock().getTime();
        const cutoff = new Date(since.getTime() - CLOCK_SKEW_MS);
        const candidates = await readTokenCandidates(client, cutoff);
        const code = latestEceppOtp(candidates, since);
        if (code !== null && code !== exclude) return code;
        if (now >= deadline)
          throw new UpstreamParseError('ebrd', 'login', 'MFA token email did not arrive in time');
        await sleep(POLL_GAP_MS, signal);
      }
    } finally {
      try {
        await client.logout();
      } catch {
        client.close();
      }
    }
  };
}

async function readTokenCandidates(
  client: ImapFlow,
  cutoff: Date,
): Promise<{ date: Date; code: string }[]> {
  const day = new Date(cutoff.getFullYear(), cutoff.getMonth(), cutoff.getDate());
  const lock = await client.getMailboxLock('INBOX');
  try {
    const uids = await client.search(
      { since: day, subject: 'Login Token Requested' },
      { uid: true },
    );
    if (uids === false || uids === undefined || uids.length === 0) return [];
    const candidates: { date: Date; code: string }[] = [];
    for await (const message of client.fetch(
      uids,
      { uid: true, envelope: true, internalDate: true, source: true },
      { uid: true },
    )) {
      const subject = message.envelope?.subject ?? '';
      const from = (message.envelope?.from ?? []).map((address) => address.address ?? '').join(' ');
      if (!isEceppOtpMessage(subject, from) || message.source === undefined) continue;
      const stamp = message.internalDate ?? message.envelope?.date;
      const date = stamp instanceof Date ? stamp : stamp === undefined ? null : new Date(stamp);
      if (date === null || Number.isNaN(date.getTime())) continue;
      if (date.getTime() < cutoff.getTime()) continue;
      const parsed = await simpleParser(message.source);
      const code = eceppOtpCode(
        parsed.text ?? (typeof parsed.html === 'string' ? parsed.html : ''),
      );
      if (code !== null) candidates.push({ date, code });
    }
    return candidates;
  } catch (caught) {
    if (caught instanceof UpstreamParseError) throw caught;
    throw new UpstreamParseError('ebrd', 'login', 'OTP mailbox read failed');
  } finally {
    lock.release();
  }
}
