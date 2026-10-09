import { afterEach, describe, expect, it, vi } from 'vitest';

import { MemoryLeaseStore } from '../testing/fakes.js';
import { withLease } from './lease.js';

const LEASE = { key: 'test:lease', ttlMs: 3000 };

function recordingLog() {
  const warnings: string[] = [];
  return {
    warnings,
    log: {
      warn: (_fields: object, message: string) => {
        warnings.push(message);
      },
    },
  };
}

/** Leases whose renewals can be counted and made to fail. */
class CountingLeases extends MemoryLeaseStore {
  renewals = 0;
  keep = true;

  override renew(key: string, token: string): Promise<boolean> {
    this.renewals += 1;
    return this.keep ? super.renew(key, token) : Promise.resolve(false);
  }
}

describe('withLease', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs the work while holding the lease and frees it afterwards', async () => {
    const leases = new MemoryLeaseStore();
    const { log } = recordingLog();
    const outcome = await withLease(leases, LEASE, log, () => {
      expect(leases.holders.has(LEASE.key)).toBe(true);
      return Promise.resolve(42);
    });
    expect(outcome).toEqual({ held: true, value: 42 });
    expect(leases.holders.size).toBe(0);
  });

  it('leaves the work undone while someone else holds the lease', async () => {
    const leases = new MemoryLeaseStore();
    await leases.acquire(LEASE.key);
    const { log } = recordingLog();
    let ran = false;
    const outcome = await withLease(leases, LEASE, log, () => {
      ran = true;
      return Promise.resolve(1);
    });
    expect(outcome).toEqual({ held: false });
    expect(ran).toBe(false);
  });

  it('renews every third of the TTL while the work runs, and says so when it is lost', async () => {
    vi.useFakeTimers();
    const leases = new CountingLeases();
    const { log, warnings } = recordingLog();
    let finish: () => void = () => undefined;
    const running = withLease(
      leases,
      LEASE,
      log,
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    await vi.advanceTimersByTimeAsync(2500);
    expect(leases.renewals).toBe(2);
    leases.keep = false;
    await vi.advanceTimersByTimeAsync(3000);
    expect(warnings).toEqual(['lease lost to another holder; finishing anyway']);
    expect(leases.renewals).toBe(3);
    finish();
    await expect(running).resolves.toEqual({ held: true, value: undefined });
  });
});
