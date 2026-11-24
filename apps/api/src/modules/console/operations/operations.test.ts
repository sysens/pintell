import { consoleQueuesSchema, consoleSystemSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { testConfig } from '../../../testing/test-config.js';
import { archiveProgress, summariseBackfill } from '../shared/archive-progress.js';
import { consoleSettings, NOW } from '../testing/console-fakes.js';
import { buildSyncHealth, syncFreshness } from './overview.service.js';
import { toQueueStats } from './queues.service.js';
import { configSummary, storageSummary, workersPerQueue } from './system.service.js';

describe('toQueueStats', () => {
  it('maps BullMQ counts and failed jobs to the contract, newest failures first', () => {
    const stats = toQueueStats(
      'extract',
      false,
      { waiting: 3, prioritized: 2, active: 1, delayed: 0, failed: 7, completed: 40 },
      [
        {
          id: '42',
          name: 'extract-notice',
          failedReason: '  model timeout  ',
          attemptsMade: 2,
          finishedOn: Date.parse('2026-09-24T09:00:00Z'),
          processedOn: undefined,
        },
        {
          id: undefined,
          name: 'extract-notice',
          failedReason: 'never stored',
          attemptsMade: 1,
          finishedOn: undefined,
          processedOn: undefined,
        },
        {
          id: '43',
          name: 'extract-pending',
          failedReason: '',
          attemptsMade: 1,
          finishedOn: undefined,
          processedOn: Date.parse('2026-09-24T08:00:00Z'),
        },
      ],
    );
    expect(stats).toEqual({
      name: 'extract',
      paused: false,
      counts: { waiting: 5, active: 1, delayed: 0, failed: 7, completed: 40 },
      recentFailures: [
        {
          jobId: '42',
          name: 'extract-notice',
          failedReason: 'model timeout',
          attemptsMade: 2,
          failedAt: '2026-09-24T09:00:00.000Z',
        },
        {
          jobId: '43',
          name: 'extract-pending',
          failedReason: null,
          attemptsMade: 1,
          failedAt: '2026-09-24T08:00:00.000Z',
        },
      ],
    });
    expect(
      consoleQueuesSchema.parse({ checkedAt: NOW.toISOString(), queues: [stats] }),
    ).toBeTruthy();
  });

  it('treats missing or broken counts as zero and cuts runaway reasons', () => {
    const stats = toQueueStats('notify', true, { waiting: Number.NaN, failed: -1 }, [
      {
        id: '1',
        name: 'deadline-reminder',
        failedReason: 'x'.repeat(2000),
        attemptsMade: 1,
        finishedOn: undefined,
        processedOn: undefined,
      },
    ]);
    expect(stats.counts).toEqual({ waiting: 0, active: 0, delayed: 0, failed: 0, completed: 0 });
    expect(stats.recentFailures[0]?.failedReason).toHaveLength(500);
    expect(stats.recentFailures[0]?.failedAt).toBeNull();
  });
});

describe('buildSyncHealth', () => {
  it('lists every source and status, counting partial runs as failures', () => {
    const health = buildSyncHealth(
      [
        { source: 'worldbank', status: 'success', count: 40 },
        { source: 'worldbank', status: 'partial', count: 2 },
        { source: 'adb', status: 'failed', count: 3 },
      ],
      [{ source: 'adb', startedAt: NOW, status: 'failed' }],
      [],
      24,
    );
    expect(health.map((entry) => entry.source)).toEqual([
      'worldbank',
      'adb',
      'ebrd',
      'aiib',
      'ungm',
      'isdb',
      'afdb',
      'ec',
      'ted',
      'iadb',
      'grantsgov',
    ]);
    expect(health[0]).toMatchObject({ runsInWindow: 42, failuresInWindow: 2, lastRunAt: null });
    expect(health[1]).toMatchObject({
      failuresInWindow: 3,
      lastRunAt: NOW.toISOString(),
      lastRunStatus: 'failed',
      lastSuccessAt: null,
    });
    expect(health[2]?.byStatus).toHaveLength(4);
  });
});

describe('syncFreshness', () => {
  const minutesAgo = (minutes: number): string =>
    new Date(NOW.getTime() - minutes * 60_000).toISOString();

  it('counts a completed run that wrote nothing as a sync', () => {
    expect(syncFreshness(minutesAgo(72), minutesAgo(3), NOW, 15)).toEqual({
      lastSyncedAt: minutesAgo(3),
      minutesSinceSync: 3,
      stale: false,
    });
  });

  it('is stale once neither a run nor a write is recent', () => {
    expect(syncFreshness(minutesAgo(40), minutesAgo(20), NOW, 15)).toMatchObject({
      minutesSinceSync: 20,
      stale: true,
    });
    expect(syncFreshness(null, null, NOW, 15)).toEqual({
      lastSyncedAt: null,
      minutesSinceSync: null,
      stale: true,
    });
  });
});

describe('archive progress (ported summariseBackfill)', () => {
  it('measures coverage in partitions and reach under the offset cap', () => {
    const partitions = [
      { key: 'recent', status: 'completed' as const, nextOffset: 100_000, upstreamTotal: 413_000 },
      {
        key: 'country:India',
        status: 'running' as const,
        nextOffset: 30_000,
        upstreamTotal: 150_000,
      },
      { key: 'country:Nepal', status: 'pending' as const, nextOffset: 0, upstreamTotal: null },
    ];
    expect(summariseBackfill(partitions)).toEqual({
      partitionsTotal: 3,
      partitionsCompleted: 1,
      partitionsPending: 2,
      percent: 33.3,
      rowsWalked: 130_000,
      rowsReachableKnown: 200_000,
      upstreamTotal: 413_000,
      complete: false,
    });
    expect(archiveProgress([], { enabled: false, noticesStored: 12 })).toMatchObject({
      enabled: false,
      noticesStored: 12,
      percent: 0,
      complete: false,
    });
  });
});

describe('system summary', () => {
  it('says when stored documents pass the harvest storage guard', () => {
    expect(storageSummary(21.5 * 1024 ** 3, 20)).toEqual([
      { key: 'harvest.storedGb', value: 21.5 },
      { key: 'harvest.storageFull', value: true },
    ]);
    expect(storageSummary(null, 20).map((entry) => entry.value)).toEqual([null, null]);
  });

  it('reports configuration without any secret and counts workers per queue', () => {
    const config = testConfig();
    const entries = configSummary(config, consoleSettings());
    const text = JSON.stringify(entries);
    for (const secret of [
      config.clerk.secretKey,
      config.clerk.webhookSigningSecret,
      config.storage.secretAccessKey,
      config.database.url,
      config.redisUrl,
    ]) {
      expect(text).not.toContain(secret);
    }
    const workers = workersPerQueue([
      { release: 'r1', queues: ['ingest', 'notify'] },
      { release: 'r1', queues: ['ingest'] },
    ]);
    expect(workers.find((entry) => entry.queue === 'ingest')?.workers).toBe(2);
    expect(workers.find((entry) => entry.queue === 'extract')?.workers).toBe(0);
    const system = {
      checkedAt: NOW.toISOString(),
      version: 'v',
      environment: 'test',
      checks: {
        database: { ok: true, latencyMs: 1, detail: null },
        redis: { ok: true, latencyMs: 1, detail: null },
        permify: { ok: false, latencyMs: null, detail: 'timed out after 2000 ms' },
        queues: { ok: true, latencyMs: 2, detail: null },
      },
      workers,
      config: entries,
    };
    expect(consoleSystemSchema.parse(system)).toEqual(system);
  });
});
