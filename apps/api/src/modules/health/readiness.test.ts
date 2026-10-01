import { healthReadySchema, type ServiceCheck } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { aggregateReadiness, DependencyNotReady, readinessSchema, runProbe } from './readiness.js';

const ok: ServiceCheck = { ok: true, latencyMs: 3, detail: null };
const down: ServiceCheck = { ok: false, latencyMs: null, detail: 'timed out after 2000 ms' };
const worker = { release: 'abc123', queues: ['ingest', 'notify'] };

describe('aggregateReadiness', () => {
  it('is ok when every dependency answers and a worker is alive', () => {
    const readiness = aggregateReadiness(
      { database: ok, redis: ok, permify: ok },
      [{ ...worker, at: '2026-09-24T10:00:00Z' }],
      'abc123',
    );
    expect(readiness).toEqual({
      status: 'ok',
      version: 'abc123',
      checks: { database: ok, redis: ok, permify: ok },
      workers: [worker],
    });
    // The contracts shape is a subset: clients that only know it still parse it.
    expect(healthReadySchema.parse(readiness).status).toBe('ok');
    expect(readinessSchema.parse(readiness)).toEqual(readiness);
  });

  it('is degraded, not down, when no worker is alive', () => {
    expect(aggregateReadiness({ database: ok, redis: ok, permify: ok }, [], 'v').status).toBe(
      'degraded',
    );
  });

  it.each(['database', 'redis', 'permify'] as const)('is down when %s fails', (failed) => {
    const checks = { database: ok, redis: ok, permify: ok, [failed]: down };
    expect(aggregateReadiness(checks, [worker], 'v').status).toBe('down');
  });
});

describe('runProbe', () => {
  it('measures a passing probe', async () => {
    let tick = 100;
    const check = await runProbe(
      () => Promise.resolve(),
      1000,
      () => (tick += 7),
    );
    expect(check).toEqual({ ok: true, latencyMs: 7, detail: null });
  });

  it('reports a timeout and aborts the probe', async () => {
    let aborted = false;
    const check = await runProbe(
      (signal) =>
        new Promise<void>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            aborted = true;
            reject(new Error('query cancelled'));
          });
        }),
      20,
    );
    expect(check).toEqual({ ok: false, latencyMs: null, detail: 'timed out after 20 ms' });
    expect(aborted).toBe(true);
  });

  it('names the failure class, never the message (it may hold a connection string)', async () => {
    const check = await runProbe(
      () => Promise.reject(new Error('password authentication failed for user "pintell"')),
      1000,
    );
    expect(check).toEqual({ ok: false, latencyMs: null, detail: 'Error' });
    const notReady = await runProbe(
      () => Promise.reject(new DependencyNotReady('no authorization schema written')),
      1000,
    );
    expect(notReady.detail).toBe('no authorization schema written');
  });
});
