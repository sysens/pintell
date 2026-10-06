import { JobPayloadError } from '@pintell/jobs';
import { UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';

import { RecordingReporter, silentLogger } from '../testing/fakes.js';
import { type JobContext, type QueueProcessor, queueProcessor } from './handler.js';
import { JobRunner, requestIdOf, type RunnableJob, UnknownJobError } from './job-runner.js';

function job(overrides: Partial<RunnableJob> = {}): RunnableJob {
  return {
    id: 'job-7',
    name: 'saved-search-digest',
    data: { frequency: 'daily', requestId: 'req-42' },
    attemptsMade: 0,
    opts: { attempts: 4 },
    ...overrides,
  };
}

function notifyProcessor(seen: JobContext[], failure: Error | null = null): QueueProcessor {
  return queueProcessor('notify', {
    'operator-new-organization': () => Promise.resolve({}),
    'deadline-reminder': () => Promise.resolve({}),
    'profile-freshness': () => Promise.resolve({}),
    'saved-search-digest': (payload, context) => {
      seen.push(context);
      if (failure !== null) {
        return Promise.reject(failure);
      }
      return Promise.resolve({ frequency: payload.frequency });
    },
  });
}

describe('JobRunner', () => {
  const signal = new AbortController().signal;

  it('parses the payload and hands the handler the request id of whoever queued it', async () => {
    const seen: JobContext[] = [];
    const runner = new JobRunner(silentLogger(), new RecordingReporter());
    const result = await runner.run(notifyProcessor(seen), job(), signal);
    expect(result).toEqual({ frequency: 'daily' });
    expect(seen[0]).toMatchObject({
      queue: 'notify',
      name: 'saved-search-digest',
      jobId: 'job-7',
      requestId: 'req-42',
      attempt: 1,
    });
  });

  it('falls back to the job id when no request id was sent', async () => {
    const seen: JobContext[] = [];
    const runner = new JobRunner(silentLogger(), new RecordingReporter());
    await runner.run(notifyProcessor(seen), job({ data: { frequency: 'weekly' } }), signal);
    expect(seen[0]?.requestId).toBe('job-7');
  });

  it('fails an unknown job name at once, without retries, and reports it', async () => {
    const reporter = new RecordingReporter();
    const runner = new JobRunner(silentLogger(), reporter);
    const run = runner.run(notifyProcessor([]), job({ name: 'send-fax' }), signal);
    await expect(run).rejects.toBeInstanceOf(UnknownJobError);
    await expect(run).rejects.toBeInstanceOf(UnrecoverableError);
    expect(reporter.jobs[0]?.context).toMatchObject({ job: 'send-fax', final: true });
  });

  it('fails a malformed payload without retries', async () => {
    const runner = new JobRunner(silentLogger(), new RecordingReporter());
    const run = runner.run(notifyProcessor([]), job({ data: { frequency: 'hourly' } }), signal);
    await expect(run).rejects.toBeInstanceOf(JobPayloadError);
  });

  it('reports a handler failure with the job context and rethrows it for BullMQ to retry', async () => {
    const reporter = new RecordingReporter();
    const runner = new JobRunner(silentLogger(), reporter);
    const failure = new Error('database unavailable');
    await expect(runner.run(notifyProcessor([], failure), job(), signal)).rejects.toBe(failure);
    expect(reporter.jobs).toHaveLength(1);
    expect(reporter.jobs[0]?.context).toEqual({
      queue: 'notify',
      job: 'saved-search-digest',
      jobId: 'job-7',
      requestId: 'req-42',
      attempt: 1,
      final: false,
    });
  });

  it('marks the last attempt as final', async () => {
    const reporter = new RecordingReporter();
    const runner = new JobRunner(silentLogger(), reporter);
    const lastTry = job({ attemptsMade: 3, opts: { attempts: 4 } });
    await expect(
      runner.run(notifyProcessor([], new Error('down')), lastTry, signal),
    ).rejects.toThrow();
    expect(reporter.jobs[0]?.context.final).toBe(true);
  });
});

describe('requestIdOf', () => {
  it('reads a request id from raw data and ignores anything else', () => {
    expect(requestIdOf({ requestId: 'abc' })).toBe('abc');
    expect(requestIdOf({ requestId: '' })).toBeNull();
    expect(requestIdOf(['requestId'])).toBeNull();
    expect(requestIdOf(null)).toBeNull();
  });
});
