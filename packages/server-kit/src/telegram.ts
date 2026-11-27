import { ensureError } from '@pintell/contracts';
import { z } from 'zod';

/**
 * Operator notices over the Telegram Bot API (legacy L-42). Operators read
 * Telegram all day and their inbox once, so a new organization is announced
 * where they already are.
 *
 * The bot token never leaves this module: it is part of the request URL, so
 * no error message, log line or thrown value ever includes the URL.
 */

/** Telegram's own limit on one message. */
export const MAX_MESSAGE_CHARS = 4096;
/** Cap on any single user-supplied field, so a long name cannot crowd out the rest. */
const MAX_FIELD_CHARS = 200;

export type TelegramResult =
  { readonly sent: true } | { readonly sent: false; readonly reason: 'not_configured' };

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface TelegramConfig {
  readonly botToken?: string | undefined;
  /** A channel id (`-1001234567890`) or a public `@name`; the bot must be an admin there. */
  readonly channelId?: string | undefined;
  readonly apiUrl?: string;
  readonly timeoutMs?: number;
  /** Injected in tests; the global `fetch` otherwise. */
  readonly fetch?: FetchLike;
}

/** Telegram refused or never answered. Worth a retry: outages are minutes long. */
export class TelegramDeliveryError extends Error {
  override readonly name = 'TelegramDeliveryError';

  constructor(
    message: string,
    readonly status: number | null,
    /** Seconds Telegram asked us to wait (HTTP 429), when it said so. */
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(message);
  }
}

const telegramReplySchema = z.object({
  ok: z.boolean(),
  description: z.string().optional(),
  parameters: z.object({ retry_after: z.number().int().nonnegative().optional() }).optional(),
});

/** The three characters Telegram's HTML mode reserves, plus `"` for attribute values. */
export function escapeTelegramHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function field(value: string): string {
  const trimmed = value.trim();
  const clipped =
    trimmed.length > MAX_FIELD_CHARS ? `${trimmed.slice(0, MAX_FIELD_CHARS - 1)}…` : trimmed;
  return escapeTelegramHtml(clipped);
}

function formatUtc(instant: Date): string {
  return `${instant.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export interface NewOrganizationNotice {
  readonly organizationName: string;
  /** Already-translated label of the organization kind, when known. */
  readonly organizationKind?: string;
  readonly createdBy: {
    readonly name: string;
    readonly email?: string;
    readonly phone?: string;
  };
  readonly createdAt: Date;
  /** Console page where the organization is confirmed or rejected. */
  readonly consoleUrl?: string;
}

/**
 * The notice an operator reads and acts on: who registered, how to reach
 * them, when, and where to go to admit them — enough to decide without
 * opening the console first. HTML rather than Markdown: a name with an
 * underscore breaks Markdown parsing and Telegram then rejects the message.
 */
export function formatNewOrganizationMessage(notice: NewOrganizationNotice): string {
  const lines = [
    '<b>New organization awaiting review</b>',
    `Organization: <b>${field(notice.organizationName)}</b>`,
  ];
  if (notice.organizationKind !== undefined) {
    lines.push(`Kind: ${field(notice.organizationKind)}`);
  }
  lines.push(`Registered by: ${field(notice.createdBy.name)}`);
  if (notice.createdBy.email !== undefined) {
    lines.push(`E-mail: <code>${field(notice.createdBy.email)}</code>`);
  }
  if (notice.createdBy.phone !== undefined) {
    lines.push(`Phone: <code>${field(notice.createdBy.phone)}</code>`);
  }
  lines.push(`Registered: ${formatUtc(notice.createdAt)}`, 'Status: awaiting confirmation');
  if (notice.consoleUrl !== undefined) {
    lines.push(`<a href="${escapeTelegramHtml(notice.consoleUrl)}">Open in the console</a>`);
  }
  return lines.join('\n');
}

export interface ContactRequestNotice {
  readonly name: string;
  readonly email: string;
  /** What the visitor wrote; empty when they left only their address. */
  readonly message: string;
  /** The language they read the site in. */
  readonly locale: string;
  readonly receivedAt: Date;
}

/**
 * A message from the public contact form, as plain text for `sendText`: a
 * stranger typed every field, so nothing here is markup and nothing is
 * escaped. The fields arrive capped by the form's schema, which keeps the
 * whole message well inside Telegram's limit.
 */
export function formatContactRequestMessage(notice: ContactRequestNotice): string {
  const lines = [
    'New contact request',
    `Name: ${notice.name.trim()}`,
    `E-mail: ${notice.email.trim()}`,
    `Language: ${notice.locale}`,
    `Received: ${formatUtc(notice.receivedAt)}`,
  ];
  const message = notice.message.trim();
  if (message !== '') {
    lines.push('', 'Message:', message);
  }
  return lines.join('\n').slice(0, MAX_MESSAGE_CHARS);
}

export class TelegramNotifier {
  private readonly botToken: string;
  private readonly channelId: string;
  private readonly apiUrl: string;
  private readonly timeoutMs: number;
  private readonly fetch: FetchLike;

  constructor(config: TelegramConfig) {
    this.botToken = config.botToken?.trim() ?? '';
    this.channelId = config.channelId?.trim() ?? '';
    if ((this.botToken === '') !== (this.channelId === '')) {
      // Half a configuration is a mistake, not a choice to stay silent.
      throw new RangeError(
        'Telegram needs both TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID, or neither.',
      );
    }
    this.apiUrl = (config.apiUrl ?? 'https://api.telegram.org').replace(/\/+$/, '');
    this.timeoutMs = config.timeoutMs ?? 10_000;
    this.fetch = config.fetch ?? ((url, init) => fetch(url, init));
  }

  /** False on a deployment that chose not to be notified (every laptop). */
  get configured(): boolean {
    return this.botToken !== '';
  }

  /**
   * Posts one HTML message to the channel. Resolves `{ sent: false }` when
   * Telegram is not configured; throws `TelegramDeliveryError` when Telegram
   * refuses or does not answer in time, so a queued job retries it.
   */
  sendMessage(html: string): Promise<TelegramResult> {
    return this.post(html, 'HTML');
  }

  /**
   * Posts one message exactly as written: no parse mode, so text typed by a
   * stranger is never read as markup. Same outcomes as `sendMessage`.
   */
  sendText(text: string): Promise<TelegramResult> {
    return this.post(text, null);
  }

  private async post(text: string, parseMode: 'HTML' | null): Promise<TelegramResult> {
    if (!this.configured) {
      return { sent: false, reason: 'not_configured' };
    }
    if (text.trim() === '' || text.length > MAX_MESSAGE_CHARS) {
      throw new RangeError(`A Telegram message has 1 to ${MAX_MESSAGE_CHARS} characters.`);
    }
    let response: Response;
    try {
      response = await this.fetch(`${this.apiUrl}/bot${this.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: this.channelId,
          text,
          ...(parseMode === null ? {} : { parse_mode: parseMode }),
          link_preview_options: { is_disabled: true },
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      // The original error is not attached: some fetch errors quote the URL,
      // and the URL carries the token.
      const failure = ensureError(error);
      const reason = failure.name === 'TimeoutError' ? 'timed out' : 'could not be reached';
      const detail = failure.message.replaceAll(this.botToken, '[redacted]');
      throw new TelegramDeliveryError(`Telegram ${reason}: ${detail}`, null);
    }
    const reply = telegramReplySchema.safeParse(await response.json().catch(() => null));
    if (response.ok && reply.success && reply.data.ok) {
      return { sent: true };
    }
    // Telegram's description names the real problem ("chat not found" when the
    // bot is not an admin of the channel) and never contains the token.
    const description = reply.success
      ? (reply.data.description ?? 'no description')
      : 'unreadable reply';
    throw new TelegramDeliveryError(
      `Telegram refused the message: ${response.status} ${description.slice(0, 200)}`,
      response.status,
      reply.success ? (reply.data.parameters?.retry_after ?? null) : null,
    );
  }
}
