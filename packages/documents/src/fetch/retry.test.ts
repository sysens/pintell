import { describe, expect, it } from 'vitest';

import type { FetchOutcome } from './outcome.js';
import { statusForOutcome } from './outcome.js';
import { DEFAULT_RETRY_POLICY, isRetryableStatus, nextAttemptAt, retryDelayMs } from './retry.js';

const HOUR = 3_600_000;
const NOW = new Date('2026-09-24T00:00:00Z');

const accessDenied: FetchOutcome = {
  kind: 'access_denied',
  finalUrl: 'https://x.io/',
  status: 200,
  detail: 'wall',
};
const unreachable: FetchOutcome = {
  kind: 'unreachable',
  reason: 'http_error',
  status: 503,
  detail: 'HTTP 503',
};
const rejected: FetchOutcome = { kind: 'rejected', reason: 'forbidden_address', detail: 'private' };

describe('retryDelayMs', () => {
  it('starts at the base and doubles', () => {
    expect(retryDelayMs(1)).toBe(2 * HOUR);
    expect(retryDelayMs(2)).toBe(retryDelayMs(1) * 2);
    expect(retryDelayMs(3)).toBe(8 * HOUR);
  });

  it('stops growing at the cap', () => {
    expect(retryDelayMs(40)).toBe(DEFAULT_RETRY_POLICY.maxDays * 24 * HOUR);
    expect(retryDelayMs(1_000_000)).toBeLessThanOrEqual(3 * 24 * HOUR);
  });

  it('treats zero or negative attempts as the first', () => {
    expect(retryDelayMs(0)).toBe(retryDelayMs(1));
    expect(retryDelayMs(-5)).toBe(retryDelayMs(1));
  });

  it('honours a custom policy', () => {
    expect(retryDelayMs(1, { baseMinutes: 1, maxDays: 1 })).toBe(60_000);
  });
});

describe('nextAttemptAt', () => {
  it('schedules a retry for an access wall', () => {
    // Borrowers often open the folder up a few days on.
    expect(nextAttemptAt(accessDenied, 1, NOW)?.getTime()).toBe(NOW.getTime() + 2 * HOUR);
  });

  it('schedules a retry for an unreachable host', () => {
    expect(nextAttemptAt(unreachable, 2, NOW)?.getTime()).toBe(NOW.getTime() + 4 * HOUR);
  });

  it('never retries a refused URL', () => {
    expect(nextAttemptAt(rejected, 1, NOW)).toBeNull();
  });

  it('never retries a fetched document', () => {
    const ok: FetchOutcome = {
      kind: 'ok',
      bytes: Buffer.from('x'),
      contentType: null,
      finalUrl: 'https://x.io/',
      status: 200,
      sha256: 'a'.repeat(64),
      format: null,
    };
    expect(nextAttemptAt(ok, 1, NOW)).toBeNull();
  });
});

describe('statuses', () => {
  it('maps outcomes onto document statuses', () => {
    expect(statusForOutcome(accessDenied)).toBe('access_denied');
    expect(statusForOutcome(unreachable)).toBe('unreachable');
    expect(statusForOutcome(rejected)).toBe('rejected');
  });

  it('classifies retryable statuses from the shared contract', () => {
    expect(isRetryableStatus('access_denied')).toBe(true);
    expect(isRetryableStatus('unreachable')).toBe(true);
    expect(isRetryableStatus('pending')).toBe(true);
    expect(isRetryableStatus('no_text')).toBe(false);
    expect(isRetryableStatus('rejected')).toBe(false);
    expect(isRetryableStatus('fetched')).toBe(false);
  });
});
