import { describe, expect, it } from 'vitest';

import { reconnectPauseSeconds } from './client.js';

describe('reconnectPauseSeconds', () => {
  const longest = (): number => 1;
  const shortest = (): number => 0;

  it('doubles from a tenth of a second and stops at one second', () => {
    const pauses = [1, 2, 3, 4, 5, 6, 40].map((attempt) => reconnectPauseSeconds(attempt, longest));
    expect(pauses).toEqual([0.1, 0.2, 0.4, 0.8, 1, 1, 1]);
  });

  it('shortens a pause by at most half', () => {
    expect(reconnectPauseSeconds(1, shortest)).toBe(0.05);
    expect(reconnectPauseSeconds(40, shortest)).toBe(0.5);
  });

  it('never returns zero, which would make the pool reconnect without a pause', () => {
    for (let attempt = 0; attempt <= 60; attempt += 1) {
      const pause = reconnectPauseSeconds(attempt);
      expect(pause).toBeGreaterThanOrEqual(0.05);
      expect(pause).toBeLessThanOrEqual(1);
    }
  });
});
