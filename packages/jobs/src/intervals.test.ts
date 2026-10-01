import { describe, expect, it } from 'vitest';

import { intervalPattern, isGridInterval, patternOffset } from './intervals.js';
import { schedulerArgs } from './scheduler-args.js';
import { RECURRING_SCHEDULES } from './schedules.js';

function entry(id: string) {
  const found = RECURRING_SCHEDULES.find((schedule) => schedule.id === id);
  if (found === undefined) {
    throw new Error(`no schedule ${id}`);
  }
  return found;
}

describe('schedule intervals', () => {
  it('accepts only cadences on the hour or day grid', () => {
    expect([5, 10, 15, 20, 30, 60, 120, 360, 1440].every(isGridInterval)).toBe(true);
    expect([0, 7, 45, 90, 300, 2880, 2.5].some(isGridInterval)).toBe(false);
  });

  it('reads the offset a schedule starts at', () => {
    expect(patternOffset('17 * * * *')).toBe(17);
    expect(patternOffset('1,16,31,46 * * * *')).toBe(1);
    expect(patternOffset('*/30 * * * *')).toBe(0);
    expect(patternOffset('30 16 * * *')).toBe(30);
  });

  it('keeps the offset when a schedule is retimed', () => {
    expect(intervalPattern(30, 17)).toBe('17,47 * * * *');
    expect(intervalPattern(15, 1)).toBe('1,16,31,46 * * * *');
    expect(intervalPattern(60, 34)).toBe('34 * * * *');
    expect(intervalPattern(120, 34)).toBe('34 */2 * * *');
    expect(intervalPattern(1440, 5)).toBe('5 0 * * *');
    expect(intervalPattern(5, 7)).toBe('2,7,12,17,22,27,32,37,42,47,52,57 * * * *');
    expect(() => intervalPattern(45, 0)).toThrow(RangeError);
  });

  it('reproduces the shipped cadence from its own interval and offset', () => {
    expect(intervalPattern(15, patternOffset(entry('classify').pattern))).toBe(
      entry('classify').pattern,
    );
    expect(intervalPattern(5, patternOffset(entry('sync-ebrd').pattern))).toBe(
      entry('sync-ebrd').pattern,
    );
  });

  it('applies a tuned pattern and batch size, refusing a size the job cannot take', () => {
    const args = schedulerArgs(entry('discover-links'), {
      pattern: '5 * * * *',
      sizes: { limit: 250, fetchLimit: 25 },
    });
    expect(args.repeat.pattern).toBe('5 * * * *');
    expect(args.template.data).toMatchObject({ limit: 250, fetchLimit: 25, mode: 'all' });
    expect(schedulerArgs(entry('discover-links')).repeat.pattern).toBe('*/10 * * * *');
    expect(() => schedulerArgs(entry('sync-adb'), { sizes: { limit: 5 } })).toThrow(RangeError);
    expect(() => schedulerArgs(entry('classify'), { sizes: { limit: 5000 } })).toThrow();
  });
});
