import { describe, expect, it } from 'vitest';

import type { FeatureFlags } from '../config/env.js';
import { RecordingJobProducer, silentLogger, TEST_FEATURES } from '../testing/fakes.js';
import { BOOTSTRAP_LEASE, bootstrapSync, runBootstrapSync } from './bootstrap-sync.js';

class OneLease {
  readonly taken: { key: string; ttlMs: number }[] = [];

  acquire(key: string, ttlMs: number): Promise<string | null> {
    this.taken.push({ key, ttlMs });
    return Promise.resolve(this.taken.length === 1 ? 'token' : null);
  }
}

function setup(options: { features?: Partial<FeatureFlags>; empty?: boolean } = {}) {
  const jobs = new RecordingJobProducer();
  const lease = new OneLease();
  const deps = {
    features: { ...TEST_FEATURES, ...options.features },
    queues: ['ingest', 'notify'] as const,
    mirrorIsEmpty: () => Promise.resolve(options.empty ?? true),
    lease,
    jobs,
  };
  return { jobs, lease, deps };
}

describe('bootstrapSync', () => {
  it('queues one startup sync per enabled source on an empty mirror', async () => {
    const { jobs, lease, deps } = setup({ features: { ebrdSync: false, aiibSync: false } });
    const outcome = await bootstrapSync(deps);
    expect(outcome.status).toBe('queued');
    expect(jobs.calls.map((call) => [call.name, call.inputs])).toEqual([
      ['sync-worldbank', [{ trigger: 'startup' }]],
      ['sync-adb', [{ trigger: 'startup' }]],
    ]);
    expect(lease.taken).toEqual([BOOTSTRAP_LEASE]);
  });

  it('leaves an empty database to the change feed once Pintell ingests no more', async () => {
    const { jobs, deps } = setup({ features: { ingest: false } });
    await expect(bootstrapSync(deps)).resolves.toEqual({ status: 'disabled' });
    expect(jobs.calls).toEqual([]);
  });

  it('queues once across replicas and restarts while the lease holds', async () => {
    const { jobs, deps } = setup();
    await bootstrapSync(deps);
    expect(await bootstrapSync(deps)).toEqual({ status: 'claimed_elsewhere' });
    expect(jobs.calls).toHaveLength(4);
  });

  it('does nothing when switched off, on a non-ingest worker or with notices stored', async () => {
    const off = setup({ features: { initialSync: false } });
    expect(await bootstrapSync(off.deps)).toEqual({ status: 'disabled' });
    const ai = setup();
    expect(await bootstrapSync({ ...ai.deps, queues: ['extract', 'index'] })).toEqual({
      status: 'not_ingest_consumer',
    });
    const full = setup({ empty: false });
    expect(await bootstrapSync(full.deps)).toEqual({ status: 'not_empty' });
    expect([...off.jobs.calls, ...ai.jobs.calls, ...full.jobs.calls]).toEqual([]);
    expect(full.lease.taken).toEqual([]);
  });

  it('never fails the boot when Redis refuses the enqueue', async () => {
    const { jobs, deps } = setup();
    jobs.failWith = new Error('connection refused');
    await expect(runBootstrapSync(deps, silentLogger())).resolves.toBeUndefined();
  });
});
