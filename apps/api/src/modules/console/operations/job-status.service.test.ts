import { consoleJobSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { NOW } from '../testing/console-fakes.js';
import {
  consoleJobState,
  type JobLookup,
  JobStatusService,
  type QueuedJobLike,
  toConsoleJob,
} from './job-status.service.js';

describe('consoleJobState', () => {
  it('reads every BullMQ state as an operator would', () => {
    expect(['waiting', 'prioritized', 'waiting-children'].map(consoleJobState)).toEqual([
      'waiting',
      'waiting',
      'waiting',
    ]);
    expect(['delayed', 'active', 'completed', 'failed'].map(consoleJobState)).toEqual([
      'delayed',
      'active',
      'completed',
      'failed',
    ]);
    expect(consoleJobState('unknown')).toBe('missing');
  });
});

describe('toConsoleJob', () => {
  it('reports a trimmed job as missing and cuts runaway failure reasons', () => {
    expect(toConsoleJob('maintenance', 'gone', null)).toMatchObject({
      id: 'gone',
      state: 'missing',
      result: null,
    });
    const failed = toConsoleJob('index', 'job-2', {
      id: 'job-2',
      queue: 'index',
      name: 'reindex-scope',
      state: 'failed',
      data: null,
      result: null,
      attemptsMade: 1,
      failedReason: `  ${'x'.repeat(900)}  `,
      createdAt: NOW.getTime(),
      finishedAt: null,
    });
    expect(failed.failedReason).toHaveLength(500);
    expect(consoleJobSchema.parse(failed)).toEqual(failed);
  });
});

/** Every queue answers `job-1` with the same job and knows no other id. */
function registry(job: {
  name: string;
  state: string;
  data: object;
  returnvalue: object | null;
}): JobLookup<object | null> {
  const stored: QueuedJobLike<object | null> = {
    name: job.name,
    data: job.data,
    returnvalue: job.returnvalue,
    attemptsMade: 1,
    timestamp: NOW.getTime(),
    finishedOn: NOW.getTime() + 5000,
    getState: () => Promise.resolve(job.state),
  };
  const queue = {
    getJob: (id: string) => Promise.resolve(id === 'job-1' ? stored : undefined),
  };
  return {
    ingest: queue,
    harvest: queue,
    extract: queue,
    index: queue,
    enrich: queue,
    notify: queue,
    maintenance: queue,
    mirror: queue,
  };
}

describe('JobStatusService', () => {
  it('returns the summary of a finished job', async () => {
    const service = new JobStatusService(
      registry({
        name: 'prune-out-of-scope',
        state: 'completed',
        data: { apply: false, keepBlobs: false },
        returnvalue: { dryRun: true, outOfScope: 2 },
      }),
    );
    expect(await service.job('maintenance', 'job-1')).toEqual({
      id: 'job-1',
      queue: 'maintenance',
      name: 'prune-out-of-scope',
      state: 'completed',
      attemptsMade: 1,
      result: { dryRun: true, outOfScope: 2 },
      failedReason: null,
      createdAt: NOW.toISOString(),
      finishedAt: new Date(NOW.getTime() + 5000).toISOString(),
    });
    expect(await service.job('maintenance', 'job-404')).toMatchObject({ state: 'missing' });
  });

  it('keeps the queued parameters for the prune apply check', async () => {
    const service = new JobStatusService(
      registry({ name: 'classify', state: 'active', data: { limit: 40 }, returnvalue: null }),
    );
    expect(await service.snapshot('enrich', 'job-1')).toMatchObject({
      name: 'classify',
      state: 'active',
      data: { limit: 40 },
      result: null,
    });
  });
});
