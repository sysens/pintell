import { describe, expect, it } from 'vitest';

import { HostThrottle } from './host-throttle.js';

function clock(start = 0): { now: () => number; advance: (ms: number) => void } {
  let current = start;
  return {
    now: () => current,
    advance: (ms) => {
      current += ms;
    },
  };
}

describe('HostThrottle', () => {
  it('lets the first request through and spaces the next', () => {
    const time = clock();
    const throttle = new HostThrottle({ delayMs: 1500, now: time.now });

    expect(throttle.reserve('files.gov.uz')).toBe(0);
    expect(throttle.waitFor('files.gov.uz')).toBe(1500);
    time.advance(1000);
    expect(throttle.reserve('files.gov.uz')).toBe(500);
  });

  it('queues concurrent claims instead of letting them collide', () => {
    const time = clock();
    const throttle = new HostThrottle({ delayMs: 1000, now: time.now });

    expect([throttle.reserve('a.io'), throttle.reserve('a.io'), throttle.reserve('a.io')]).toEqual([
      0, 1000, 2000,
    ]);
  });

  it('keeps hosts independent and case-insensitive', () => {
    const time = clock();
    const throttle = new HostThrottle({ delayMs: 1000, now: time.now });

    throttle.reserve('A.io');
    expect(throttle.waitFor('a.io')).toBe(1000);
    expect(throttle.reserve('b.io')).toBe(0);
  });

  it('measures the pause from completion after a slow request', () => {
    const time = clock();
    const throttle = new HostThrottle({ delayMs: 1500, now: time.now });

    throttle.reserve('slow.io');
    time.advance(30_000);
    throttle.release('slow.io');
    expect(throttle.waitFor('slow.io')).toBe(1500);
  });

  it('forgets hosts whose slot has passed', () => {
    const time = clock();
    const throttle = new HostThrottle({ delayMs: 1000, now: time.now });

    throttle.reserve('old.io');
    time.advance(5000);
    expect(throttle.reserve('new.io')).toBe(0);
    expect(throttle.waitFor('old.io')).toBe(0);
  });

  it('refuses a negative delay', () => {
    expect(() => new HostThrottle({ delayMs: -1 })).toThrow(RangeError);
  });
});
