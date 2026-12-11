import { healthReadySchema, type ServiceCheck } from '@pintell/contracts';
import { QUEUE_NAMES } from '@pintell/jobs';
import { describe, expect, it } from 'vitest';

import {
  aggregateReadiness,
  DependencyNotReady,
  readinessSchema,
  runProbe,
  HEARTBEAT_SCAN_COUNT,
  type HeartbeatScanner,
  scanHeartbeatKeys,
} from './readiness.js';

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
      // Public: releases and a count, never the queue names.
      workers: [{ release: 'abc123' }],
      queuesWithoutWorker: QUEUE_NAMES.length - worker.queues.length,
    });
    // The contracts shape is a subset: clients that only know it still parse it.
    expect(healthReadySchema.parse(readiness).status).toBe('ok');
    expect(readinessSchema.parse(readiness)).toEqual(readiness);
  });

  it('counts the queues no live worker consumes', () => {
    const everyQueue = { release: 'v', queues: [...QUEUE_NAMES] };
    const checks = { database: ok, redis: ok, permify: ok };
    expect(aggregateReadiness(checks, [worker, everyQueue], 'v').queuesWithoutWorker).toBe(0);
    expect(aggregateReadiness(checks, [], 'v').queuesWithoutWorker).toBe(QUEUE_NAMES.length);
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

describe('scanHeartbeatKeys', () => {
  /** A cursor that walks `rounds` pages; heartbeat keys sit at the given rounds, the rest is job keys. */
  function fakeRedis(rounds: number, heartbeats: Record<number, string[]>) {
    const counts: number[] = [];
    const redis: HeartbeatScanner = {
      scan: (cursor, _match, _pattern, _count, size) => {
        counts.push(size);
        const round = Number(cursor);
        const next = round + 1 >= rounds ? '0' : String(round + 1);
        return Promise.resolve([next, heartbeats[round] ?? []]);
      },
    };
    return { redis, counts };
  }

  it('reads the cursor to its end, past the old 20-round cap (2026-11-14 false rollback)', async () => {
    const { redis, counts } = fakeRedis(60, {
      3: ['pintell:worker:heartbeat:core:1'],
      45: ['pintell:worker:heartbeat:ai:8'],
    });
    const keys = await scanHeartbeatKeys(redis);
    expect(keys.sort()).toEqual([
      'pintell:worker:heartbeat:ai:8',
      'pintell:worker:heartbeat:core:1',
    ]);
    expect(counts).toHaveLength(60);
    expect(counts.every((size) => size === HEARTBEAT_SCAN_COUNT)).toBe(true);
  });

  it('drops the duplicates SCAN may return', async () => {
    const key = 'pintell:worker:heartbeat:core:1';
    const { redis } = fakeRedis(3, { 0: [key], 2: [key] });
    expect(await scanHeartbeatKeys(redis)).toEqual([key]);
  });
});
