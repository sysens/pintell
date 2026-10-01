import { describe, expect, it, vi } from 'vitest';

import { silentLog } from '../logging/log-sink.js';
import {
  ACTIVITY_WRITE_INTERVAL_MS,
  ActivityTracker,
  MAX_TRACKED_SESSIONS,
} from './activity-tracker.js';
import type { Principal } from './principal.js';

const T0 = Date.parse('2026-09-24T10:00:00.000Z');

function principal(userId: string, organizationId: string | null = 'org_1'): Principal {
  return { userId, sessionId: 'sess_1', organizationId, organizationRole: null };
}

function setup(touch = vi.fn(() => Promise.resolve())) {
  const warn = vi.fn();
  const tracker = new ActivityTracker({ touch }, { ...silentLog, warn });
  return { tracker, touch, warn };
}

/** Lets the fire-and-forget write settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('ActivityTracker', () => {
  it('writes the instant and the staleness bound for the person and the active organization', () => {
    const { tracker, touch } = setup();
    tracker.record(principal('user_1'), T0);
    expect(touch).toHaveBeenCalledExactlyOnceWith(
      'user_1',
      'org_1',
      new Date(T0),
      new Date(T0 - ACTIVITY_WRITE_INTERVAL_MS),
    );
  });

  it('writes at most once per interval per person and organization', () => {
    const { tracker, touch } = setup();
    tracker.record(principal('user_1'), T0);
    tracker.record(principal('user_1'), T0 + ACTIVITY_WRITE_INTERVAL_MS - 1);
    expect(touch).toHaveBeenCalledTimes(1);
    tracker.record(principal('user_1', 'org_2'), T0 + 1);
    tracker.record(principal('user_1', null), T0 + 2);
    expect(touch).toHaveBeenCalledTimes(3);
    tracker.record(principal('user_1'), T0 + ACTIVITY_WRITE_INTERVAL_MS);
    expect(touch).toHaveBeenCalledTimes(4);
  });

  it('logs a failed write instead of failing the request, and retries on the next one', async () => {
    const touch = vi.fn(() => Promise.reject(new Error('connection reset')));
    const { tracker, warn } = setup(touch);
    expect(() => {
      tracker.record(principal('user_1'), T0);
    }).not.toThrow();
    await settle();
    expect(warn).toHaveBeenCalledOnce();
    tracker.record(principal('user_1'), T0 + 1);
    expect(touch).toHaveBeenCalledTimes(2);
  });

  it('forgets the least recent callers first once the memory bound is reached', () => {
    const { tracker, touch } = setup();
    for (let index = 0; index <= MAX_TRACKED_SESSIONS; index += 1) {
      tracker.record(principal(`user_${String(index)}`), T0);
    }
    // user_0 was evicted, so it is written again; the newest caller is not.
    tracker.record(principal('user_0'), T0 + 1);
    tracker.record(principal(`user_${String(MAX_TRACKED_SESSIONS)}`), T0 + 1);
    expect(touch).toHaveBeenCalledTimes(MAX_TRACKED_SESSIONS + 2);
  });
});
