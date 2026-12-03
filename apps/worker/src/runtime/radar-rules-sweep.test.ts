import type { QueueName } from '@pintell/jobs';
import { describe, expect, it } from 'vitest';

import type { FeatureFlags } from '../config/env.js';
import { RecordingJobProducer, silentLogger, TEST_FEATURES } from '../testing/fakes.js';
import {
  RADAR_RULES_LEASE_TTL_MS,
  radarRulesLeaseKey,
  radarRulesSweep,
  runRadarRulesSweep,
} from './radar-rules-sweep.js';

class OneLease {
  readonly taken: { key: string; ttlMs: number }[] = [];

  acquire(key: string, ttlMs: number): Promise<string | null> {
    this.taken.push({ key, ttlMs });
    return Promise.resolve(this.taken.length === 1 ? 'token' : null);
  }
}

function setup(
  options: {
    features?: Partial<FeatureFlags>;
    queues?: readonly QueueName[];
    stale?: boolean | Error;
  } = {},
) {
  const jobs = new RecordingJobProducer();
  const lease = new OneLease();
  let checks = 0;
  const deps = {
    features: { ...TEST_FEATURES, radar: true, ...options.features },
    queues: options.queues ?? (['ingest', 'enrich'] as const),
    rulesVersion: 4,
    hasStaleRadars: () => {
      checks += 1;
      const stale = options.stale ?? true;
      return stale instanceof Error ? Promise.reject(stale) : Promise.resolve(stale);
    },
    lease,
    jobs,
  };
  return { jobs, lease, deps, checks: () => checks };
}

describe('radarRulesSweep', () => {
  it('queues one sweep when a stored radar is older than the rules, once per version', async () => {
    const { jobs, lease, deps } = setup();
    const first = await radarRulesSweep(deps);
    expect(first.status).toBe('queued');
    expect(jobs.calls.map((call) => [call.queue, call.name, call.inputs])).toEqual([
      ['enrich', 'radar-sweep', [{}]],
    ]);
    expect(lease.taken).toEqual([{ key: 'radar-rules-sweep:v4', ttlMs: RADAR_RULES_LEASE_TTL_MS }]);
    // A second replica, or a restart within the lease, queues nothing more.
    expect(await radarRulesSweep(deps)).toEqual({ status: 'claimed_elsewhere' });
    expect(jobs.calls).toHaveLength(1);
  });

  it('does nothing when every radar is current', async () => {
    const { jobs, lease, deps } = setup({ stale: false });
    expect(await radarRulesSweep(deps)).toEqual({ status: 'current' });
    expect(jobs.calls).toEqual([]);
    expect(lease.taken).toEqual([]);
  });

  it('leaves it to the process that consumes enrich, with the radar and schedules on', async () => {
    for (const options of [
      { features: { radar: false } },
      { features: { schedules: false } },
    ] as const) {
      const { jobs, deps, checks } = setup(options);
      expect(await radarRulesSweep(deps)).toEqual({ status: 'disabled' });
      expect(jobs.calls).toEqual([]);
      expect(checks()).toBe(0);
    }
    const { jobs, deps, checks } = setup({ queues: ['ingest', 'notify'] });
    expect(await radarRulesSweep(deps)).toEqual({ status: 'not_enrich_consumer' });
    expect(jobs.calls).toEqual([]);
    expect(checks()).toBe(0);
  });

  it('keys the lease by rules version, so the next change queues again', () => {
    expect(radarRulesLeaseKey(4)).not.toBe(radarRulesLeaseKey(5));
  });

  it('never stops the boot when the check fails', async () => {
    const { jobs, deps } = setup({ stale: new Error('database unavailable') });
    await expect(runRadarRulesSweep(deps, silentLogger())).resolves.toBeUndefined();
    expect(jobs.calls).toEqual([]);
  });
});
