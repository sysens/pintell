import { describe, expect, it } from 'vitest';

import { startOfSpendDay, startOfSpendMonth } from './extraction-spend.js';

const at = (iso: string): string => startOfSpendDay(new Date(iso)).toISOString();
const monthAt = (iso: string): string => startOfSpendMonth(new Date(iso)).toISOString();

describe("the spend ceilings' day and month are Tashkent's (UTC+5)", () => {
  it('starts the day at 00:00 Tashkent, 19:00 UTC the evening before', () => {
    // 2026-12-04 02:20 in Tashkent: the cap of 3 December (UTC) stopped a re-read here.
    expect(at('2026-12-03T21:20:00.000Z')).toBe('2026-12-03T19:00:00.000Z');
    expect(at('2026-12-03T19:00:00.000Z')).toBe('2026-12-03T19:00:00.000Z');
    expect(at('2026-12-03T18:59:59.999Z')).toBe('2026-12-02T19:00:00.000Z');
    expect(at('2026-12-04T10:00:00.000Z')).toBe('2026-12-03T19:00:00.000Z');
  });

  it('starts the month on the 1st at 00:00 Tashkent, across a year end', () => {
    expect(monthAt('2026-12-15T10:00:00.000Z')).toBe('2026-11-30T19:00:00.000Z');
    expect(monthAt('2026-11-30T19:30:00.000Z')).toBe('2026-11-30T19:00:00.000Z');
    expect(monthAt('2026-11-30T18:30:00.000Z')).toBe('2026-10-31T19:00:00.000Z');
    expect(monthAt('2026-12-31T19:00:00.000Z')).toBe('2026-12-31T19:00:00.000Z');
  });
});
