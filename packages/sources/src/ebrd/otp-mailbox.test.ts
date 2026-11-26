import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UpstreamParseError } from '../errors.js';
import {
  ebrdOtpFromMailbox,
  eceppOtpCode,
  isEceppOtpMessage,
  latestEceppOtp,
} from './otp-mailbox.js';

interface FakeEmail {
  subject: string;
  from: string;
  date: Date;
  body: string;
}

const state = vi.hoisted(() => ({
  connectFails: false,
  polls: [] as FakeEmail[][],
  searches: 0,
}));

vi.mock('imapflow', () => {
  interface FakeFetchMessage {
    uid: number;
    envelope: { subject: string; from: { address: string }[]; date: Date };
    internalDate: Date;
    source: Buffer;
  }
  class ImapFlow {
    on(): void {
      return undefined;
    }
    async connect(): Promise<void> {
      await Promise.resolve();
      if (state.connectFails) throw new Error('authentication failed');
    }
    async getMailboxLock(): Promise<{ release: () => void }> {
      await Promise.resolve();
      return { release: () => undefined };
    }
    async search(): Promise<number[] | false> {
      await Promise.resolve();
      const poll = currentPoll();
      state.searches++;
      return poll.length === 0 ? [] : poll.map((_, index) => index + 1);
    }
    async *fetch(): AsyncGenerator<FakeFetchMessage> {
      await Promise.resolve();
      const poll = state.polls[Math.min(state.searches - 1, state.polls.length - 1)] ?? [];
      for (const [index, email] of poll.entries()) {
        yield {
          uid: index + 1,
          envelope: { subject: email.subject, from: [{ address: email.from }], date: email.date },
          internalDate: email.date,
          source: Buffer.from(
            `From: ${email.from}\r\nSubject: ${email.subject}\r\n\r\n${email.body}`,
          ),
        };
      }
    }
    async logout(): Promise<void> {
      await Promise.resolve();
    }
    async close(): Promise<void> {
      await Promise.resolve();
    }
  }
  function currentPoll(): FakeEmail[] {
    return state.polls[Math.min(state.searches, state.polls.length - 1)] ?? [];
  }
  return { ImapFlow };
});

const config = { user: 'mailbox@example.com', appPassword: 'app-password' };
const tokenEmail = (date: Date, code: string): FakeEmail => ({
  subject: 'ECEPP - Login Token Requested',
  from: 'noreply_at_ecepp.ebrd.com_anonymed@duck.com',
  date,
  body: `Dear user,\r\n\r\nYour MFA verification code is ${code}. Please note, this code will expire after 30 minutes of being issued.\r\n`,
});

let now: number;
const provider = () =>
  ebrdOtpFromMailbox(config, {
    clock: () => new Date(now),
    sleep: async (ms) => {
      now += ms;
      await Promise.resolve();
    },
  });

beforeEach(() => {
  now = Date.parse('2026-11-17T18:00:00Z');
  state.connectFails = false;
  state.polls = [[]];
  state.searches = 0;
});

describe('token email recognition', () => {
  it('extracts the six-digit code from the email body', () => {
    expect(eceppOtpCode('Your MFA verification code is 144179. Please note')).toBe('144179');
    expect(eceppOtpCode('no digits here')).toBeNull();
    expect(eceppOtpCode('code is 12345')).toBeNull();
  });

  it('recognizes the ECEPP token email through the duck.com mask', () => {
    expect(
      isEceppOtpMessage(
        'ECEPP - Login Token Requested',
        'noreply_at_ecepp.ebrd.com_anonymed@duck.com',
      ),
    ).toBe(true);
    expect(isEceppOtpMessage('Login Token Requested', 'someone@elsewhere.com')).toBe(false);
    expect(isEceppOtpMessage('Newsletter', 'noreply_at_ecepp.ebrd.com@duck.com')).toBe(false);
  });

  it('picks the newest fresh token and tolerates a minute of clock skew', () => {
    const since = new Date(now);
    const old = { date: new Date(now - 10 * 60_000), code: '111111' };
    const skewed = { date: new Date(now - 30_000), code: '222222' };
    const fresh = { date: new Date(now + 2_000), code: '333333' };
    expect(latestEceppOtp([old, fresh, skewed], since)).toBe('333333');
    expect(latestEceppOtp([old], since)).toBeNull();
    expect(latestEceppOtp([skewed], since)).toBe('222222');
    expect(latestEceppOtp([], since)).toBeNull();
  });
});

describe('mailbox polling', () => {
  it('ignores expired tokens and waits for the email this login triggered', async () => {
    const since = new Date(now);
    const expired = tokenEmail(new Date(now - 40 * 60_000), '111111');
    const fresh = tokenEmail(new Date(now + 1_000), '144179');
    state.polls = [[expired], [expired, fresh]];
    await expect(provider()(since)).resolves.toBe('144179');
    expect(state.searches).toBe(2);
  });

  it("skips the previous attempt's code inside the skew window and waits for the new email", async () => {
    const spent = tokenEmail(new Date(now - 30_000), '111111');
    const fresh = tokenEmail(new Date(now + 1_000), '144179');
    state.polls = [[spent], [spent, fresh]];
    await expect(provider()(new Date(now), undefined, '111111')).resolves.toBe('144179');
    expect(state.searches).toBe(2);
  });

  it('prefers the email this challenge triggered over an older one', async () => {
    const older = tokenEmail(new Date(now - 5 * 60_000), '555555');
    const fresh = tokenEmail(new Date(now + 1_000), '144179');
    state.polls = [[older, fresh]];
    await expect(provider()(new Date(now))).resolves.toBe('144179');
  });

  it('never submits a token email that predates the challenge', async () => {
    state.polls = [[tokenEmail(new Date(now - 40 * 60_000), '111111')]];
    await expect(provider()(new Date(now))).rejects.toThrow('did not arrive in time');
  });

  it('gives up when no token email arrives within the deadline', async () => {
    await expect(provider()(new Date(now))).rejects.toThrow('did not arrive in time');
    expect(state.searches).toBeGreaterThanOrEqual(24);
  });

  it('fails as a login error when the mailbox rejects the sign-in', async () => {
    state.connectFails = true;
    const failure = await provider()(new Date(now)).then(
      () => null,
      (error: Error) => error,
    );
    expect(failure).toBeInstanceOf(UpstreamParseError);
    expect(failure?.message).toContain('OTP mailbox sign-in failed');
    expect(failure?.message).not.toContain(config.user);
  });

  it('stops polling when the run is aborted', async () => {
    const abort = new AbortController();
    abort.abort();
    await expect(provider()(new Date(now), abort.signal)).rejects.toThrow('aborted');
  });
});
