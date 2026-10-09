import { describe, expect, it } from 'vitest';

import { FixedClock } from '../../testing/fakes.js';
import { MemorySpendLedger } from './__fixtures__/memory-spend-ledger.js';
import { extractionCall, SMALLEST_CALL, worstCaseUsd } from './call-estimate.js';
import { isAccountRefusal, PROVIDER_PAUSE_MS, SpendGuard } from './spend-cap.js';

const now = new Date('2026-10-07T17:16:00.000Z');
const later = (ms: number) => new Date(now.getTime() + ms);
const CAPS = { dailyUsd: 5, monthlyUsd: 50 };

function guard(model = 'claude-opus-5') {
  const ledger = new MemorySpendLedger();
  const clock = new FixedClock(now);
  return { ledger, clock, guard: new SpendGuard(ledger, CAPS, model, clock) };
}

describe('the provider pause', () => {
  it('tells an account refusal from a tender’s own failure', () => {
    expect(isAccountRefusal('L3: payment_required: 402 Insufficient balance')).toBe(true);
    expect(isAccountRefusal('L2: authentication: invalid x-api-key')).toBe(true);
    expect(isAccountRefusal('L2: server_error: 502 Unable to read from stream')).toBe(false);
    expect(isAccountRefusal('L3: invalid_json: Unterminated string')).toBe(false);
    expect(isAccountRefusal(null)).toBe(false);
  });

  it('rests the paid layers after a refusal and resumes on its own', async () => {
    const { guard: spend, clock } = guard();
    spend.noteFailure('L2: server_error: 502', now);
    await expect(spend.reached(['L1', 'L2'], now)).resolves.toBeNull();
    spend.noteFailure('L3: payment_required: 402 Insufficient balance', now);
    await expect(spend.reached(['L1', 'L2'], later(60_000))).resolves.toBe('provider');
    clock.current = later(60_000);
    await expect(spend.open('extraction').cover([SMALLEST_CALL])).resolves.toBe('provider');
    // The free rule layer never waits.
    await expect(spend.reached(['L1'], later(60_000))).resolves.toBeNull();
    await expect(spend.reached(['L1', 'L2'], later(PROVIDER_PAUSE_MS))).resolves.toBeNull();
  });
});

describe('the spend ceilings', () => {
  it('counts what running jobs hold, so the last dollar is spent once', async () => {
    const { guard: spend, ledger } = guard();
    ledger.settled = { todayUsd: 4.2, monthUsd: 4.2 };
    const first = spend.open('extraction');
    const second = spend.open('similarity');
    await expect(first.cover([extractionCall(20_000)])).resolves.toBeNull();
    // 4.20 settled and 0.49 held leave 0.31: another worst-case call does not fit.
    await expect(second.cover([extractionCall(20_000)])).resolves.toBe('daily');
    await expect(spend.reached(['L2'], now)).resolves.toBe('daily');
    await spend.release(first);
    await expect(second.cover([extractionCall(20_000)])).resolves.toBeNull();
  });

  it('grows one hold call by call', async () => {
    const { guard: spend, ledger } = guard();
    const hold = spend.open('extraction');
    await hold.cover([SMALLEST_CALL]);
    await hold.cover([SMALLEST_CALL, SMALLEST_CALL]);
    expect(ledger.holds.size).toBe(1);
    expect([...ledger.holds.values()][0]).toBeCloseTo(1.35, 6);
  });

  it('treats a model without a price as a ceiling reached, never as free', async () => {
    const { guard: spend, ledger } = guard('claude-sonnet-5-5');
    await expect(spend.reached(['L1', 'L2'], now)).resolves.toBe('unpriced');
    await expect(spend.open('extraction').cover([SMALLEST_CALL])).resolves.toBe('unpriced');
    expect(ledger.asked).toEqual([]);
  });
});

describe('worstCaseUsd', () => {
  it('prices every prompt token at the cache-write rate and the whole output budget', () => {
    // Opus 5: $6.25 per million written to the cache, $25 per million out.
    expect(worstCaseUsd('claude-opus-5', [{ inputTokens: 1_000_000, maxOutputTokens: 0 }])).toBe(
      6.25,
    );
    expect(worstCaseUsd('claude-opus-5', [SMALLEST_CALL])).toBe(0.45);
    expect(worstCaseUsd('claude-sonnet-5-5', [SMALLEST_CALL])).toBeNull();
  });
});
