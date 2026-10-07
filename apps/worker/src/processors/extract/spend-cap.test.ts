import { describe, expect, it } from 'vitest';

import { MemoryExtractionStore } from './__fixtures__/memory-extraction-store.js';
import { isAccountRefusal, PROVIDER_PAUSE_MS, SpendGuard } from './spend-cap.js';

const now = new Date('2026-10-07T17:16:00.000Z');
const later = (ms: number) => new Date(now.getTime() + ms);

describe('the provider pause', () => {
  it('tells an account refusal from a tender’s own failure', () => {
    expect(isAccountRefusal('L3: payment_required: 402 Insufficient balance')).toBe(true);
    expect(isAccountRefusal('L2: authentication: invalid x-api-key')).toBe(true);
    expect(isAccountRefusal('L2: server_error: 502 Unable to read from stream')).toBe(false);
    expect(isAccountRefusal('L3: invalid_json: Unterminated string')).toBe(false);
    expect(isAccountRefusal(null)).toBe(false);
  });

  it('rests the paid layers after a refusal and resumes on its own', async () => {
    const guard = new SpendGuard(new MemoryExtractionStore(), { dailyUsd: 5, monthlyUsd: 50 });
    guard.noteFailure('L2: server_error: 502', now);
    await expect(guard.reached(['L1', 'L2'], now)).resolves.toBeNull();
    guard.noteFailure('L3: payment_required: 402 Insufficient balance', now);
    await expect(guard.reached(['L1', 'L2'], later(60_000))).resolves.toBe('provider');
    // The free rule layer never waits.
    await expect(guard.reached(['L1'], later(60_000))).resolves.toBeNull();
    await expect(guard.reached(['L1', 'L2'], later(PROVIDER_PAUSE_MS))).resolves.toBeNull();
  });
});
