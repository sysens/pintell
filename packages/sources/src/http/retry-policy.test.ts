import { describe, expect, it } from 'vitest';

import {
  EBRD_RETRY_POLICY,
  WORLDBANK_RETRY_POLICY,
  isRetryableStatus,
  parseRetryAfterMs,
  retryDelayMs,
} from './retry-policy.js';

const NOW = new Date('2026-09-24T12:00:00Z');

describe('retryDelayMs', () => {
  it('backs off exponentially from the base', () => {
    const noHint = { status: 503, retryAfter: undefined };
    expect(retryDelayMs(WORLDBANK_RETRY_POLICY, 1, noHint, NOW)).toBe(1500);
    expect(retryDelayMs(WORLDBANK_RETRY_POLICY, 2, noHint, NOW)).toBe(3000);
    expect(retryDelayMs(WORLDBANK_RETRY_POLICY, 3, noHint, NOW)).toBe(6000);
    expect(retryDelayMs(WORLDBANK_RETRY_POLICY, 40, noHint, NOW)).toBe(120_000);
  });

  it("uses the server's Retry-After on 429/503, capped", () => {
    expect(retryDelayMs(WORLDBANK_RETRY_POLICY, 1, { status: 429, retryAfter: '7' }, NOW)).toBe(
      7000,
    );
    expect(retryDelayMs(WORLDBANK_RETRY_POLICY, 1, { status: 503, retryAfter: '86400' }, NOW)).toBe(
      120_000,
    );
    // Not a status that carries the header meaningfully: the backoff stands.
    expect(retryDelayMs(WORLDBANK_RETRY_POLICY, 1, { status: 500, retryAfter: '7' }, NOW)).toBe(
      1500,
    );
  });

  it('reads both Retry-After forms', () => {
    expect(parseRetryAfterMs('120', NOW)).toBe(120_000);
    expect(parseRetryAfterMs('Thu, 24 Sep 2026 12:00:30 GMT', NOW)).toBe(30_000);
    expect(parseRetryAfterMs('soon', NOW)).toBeNull();
  });
});

describe('per-source policies', () => {
  it('never retries EBRD into its rate limiter', () => {
    // ECEPP answers overload by blocking the caller's IP; a 429 retried is how the ban starts.
    expect(isRetryableStatus(EBRD_RETRY_POLICY, 'GET', 429)).toBe(false);
    expect(isRetryableStatus(EBRD_RETRY_POLICY, 'GET', 503)).toBe(true);
    expect(EBRD_RETRY_POLICY.attempts).toBe(2);
  });

  it('retries the World Bank on 429 and 5xx, GET only, never a plain 4xx', () => {
    expect(isRetryableStatus(WORLDBANK_RETRY_POLICY, 'GET', 429)).toBe(true);
    expect(isRetryableStatus(WORLDBANK_RETRY_POLICY, 'GET', 404)).toBe(false);
    expect(isRetryableStatus(WORLDBANK_RETRY_POLICY, 'POST', 503)).toBe(false);
  });
});
