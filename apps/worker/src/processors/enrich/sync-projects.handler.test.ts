import type { ProjectScheduleState } from '@pintell/sources/worldbank';
import { describe, expect, it } from 'vitest';

import { workerTunables } from '../../config/tunables.js';
import {
  FixedClock,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import { ProjectSweepStore, SyncProjectsHandler } from './sync-projects.handler.js';

const NOW = new Date('2026-09-24T08:00:00.000Z');
const DAY = 86_400_000;

class MemorySweep extends ProjectSweepStore {
  readonly unmirroredCalls: { limit: number; now: Date; members: readonly string[] | null }[] = [];
  staleBefore: Date | null = null;

  constructor(
    private readonly fresh: string[],
    private readonly mirrored: ProjectScheduleState[],
  ) {
    super();
  }

  unmirrored(limit: number, now: Date, members: readonly string[] | null): Promise<string[]> {
    this.unmirroredCalls.push({ limit, now, members });
    return Promise.resolve(this.fresh.slice(0, limit));
  }

  due(limit: number, _now: Date, staleBefore: Date): Promise<ProjectScheduleState[]> {
    this.staleBefore = staleBefore;
    return Promise.resolve(this.mirrored.slice(0, limit));
  }
}

function setup(store: MemorySweep, refreshDays?: number) {
  const jobs = new RecordingJobProducer();
  const settings = testSettings({}, workerTunables({ PROJECT_REFRESH_DAYS: refreshDays }));
  const handler = new SyncProjectsHandler(store, jobs, new FixedClock(NOW), settings);
  return { jobs, handler };
}

describe('SyncProjectsHandler', () => {
  it('asks for projects of open focus notices and queues new, retry and stale tiers in order', async () => {
    const store = new MemorySweep(
      ['P100001', 'P100002'],
      [
        {
          projectId: 'P200001',
          errorCount: 2,
          nextRetryAt: new Date(NOW.getTime() - 1000),
          fetchedAt: null,
        },
        {
          projectId: 'P300001',
          errorCount: 0,
          nextRetryAt: null,
          fetchedAt: new Date(NOW.getTime() - 30 * DAY),
        },
      ],
    );
    const { jobs, handler } = setup(store);
    const result = await handler.handle({ limit: 20 }, testContext({ requestId: 'req-1' }));
    expect(store.unmirroredCalls[0]).toMatchObject({ limit: 20, now: NOW });
    expect(store.unmirroredCalls[0]?.members).toContain('Uzbekistan');
    expect(result).toEqual({ new: 2, retry: 1, stale: 1, queued: 4, invalidIds: 0 });
    expect(jobs.calls[0]).toMatchObject({
      queue: 'ingest',
      name: 'sync-project',
      inputs: [
        { projectId: 'P100001' },
        { projectId: 'P100002' },
        { projectId: 'P200001' },
        { projectId: 'P300001' },
      ],
      options: { requestId: 'req-1' },
    });
  });

  it('counts ids the job schema would refuse instead of queueing them', async () => {
    const store = new MemorySweep(['P100001', 'not a project id'], []);
    const { jobs, handler } = setup(store);
    const result = await handler.handle({ limit: 20 }, testContext());
    expect(result).toMatchObject({ new: 2, queued: 1, invalidIds: 1 });
    expect(jobs.calls[0]?.inputs).toEqual([{ projectId: 'P100001' }]);
  });

  it('bounds the batch and follows the deployment refresh period', async () => {
    const store = new MemorySweep(['P100001', 'P100002', 'P100003'], []);
    const { jobs, handler } = setup(store, 30);
    await handler.handle({ limit: 2 }, testContext());
    expect(store.staleBefore?.getTime()).toBe(NOW.getTime() - 30 * DAY);
    expect(jobs.calls[0]?.inputs).toHaveLength(2);
  });
});
