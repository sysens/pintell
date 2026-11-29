import { setTimeout as sleep } from 'node:timers/promises';

import { JobPayloadError } from '@pintell/jobs';
import { DelayedError, UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';

import { RecordingReporter, silentLogger } from '../testing/fakes.js';
import { type JobContext, type QueueProcessor, queueProcessor } from './handler.js';
import { DeferJob, WorkerShutdownError } from './interruptions.js';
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
    'contact-request': () => Promise.resolve({}),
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

  it('leaves a job the shutdown cut off to the retry policy, without reporting it', async () => {
    const reporter = new RecordingReporter();
    const runner = new JobRunner(silentLogger(), reporter);
    const shutdown = new AbortController();
    shutdown.abort(new WorkerShutdownError('worker shutdown deadline passed'));
    const run = runner.run(notifyProcessor([], new Error('aborted')), job(), shutdown.signal);
    await expect(run).rejects.toThrow('aborted');
    expect(reporter.jobs).toEqual([]);
  });

  it('moves a deferred job back to the delayed set without a failure or an attempt', async () => {
    const reporter = new RecordingReporter();
    const runner = new JobRunner(silentLogger(), reporter);
    const delayed: { timestamp: number; token: string | undefined }[] = [];
    const deferring = job({
      moveToDelayed: (timestamp, token) => {
        delayed.push({ timestamp, token });
        return Promise.resolve();
      },
    });
    const before = Date.now();
    const run = runner.run(
      notifyProcessor([], new DeferJob(60_000, 'busy')),
      deferring,
      signal,
      'lock-1',
    );
    await expect(run).rejects.toBeInstanceOf(DelayedError);
    expect(delayed).toHaveLength(1);
    expect(delayed[0]?.token).toBe('lock-1');
    expect(delayed[0]?.timestamp).toBeGreaterThanOrEqual(before + 60_000);
    expect(reporter.jobs).toEqual([]);
  });
});

describe('JobRunner while the database is down', () => {
  const pauses = { firstMs: 1, longestMs: 2 };
  const failure = new Error('connect ECONNREFUSED');

  /** A database that answers only once `up` is set. */
  function database() {
    const state = { up: false, pings: 0 };
    const ping = (): Promise<void> => {
      state.pings += 1;
      return state.up ? Promise.resolve() : Promise.reject(new Error('still down'));
    };
    return { state, hold: { ping, pauses } };
  }

  it('rethrows at once when the database answers: the failure was the job’s own', async () => {
    const { state, hold } = database();
    state.up = true;
    const runner = new JobRunner(silentLogger(), new RecordingReporter(), hold);
    const run = runner.run(notifyProcessor([], failure), job(), new AbortController().signal);
    await expect(run).rejects.toBe(failure);
    expect(state.pings).toBe(1);
  });

  it('keeps the slot of the failed job until the database answers again', async () => {
    const { state, hold } = database();
    const reporter = new RecordingReporter();
    const runner = new JobRunner(silentLogger(), reporter, hold);
    let settled = false;
    const run = runner
      .run(notifyProcessor([], failure), job(), new AbortController().signal)
      .finally(() => {
        settled = true;
      });
    run.catch(() => undefined);
    await sleep(30);
    expect(settled).toBe(false);
    expect(reporter.jobs).toHaveLength(1);
    state.up = true;
    await expect(run).rejects.toBe(failure);
    expect(state.pings).toBeGreaterThan(2);
  });

  it('gives the slot back when the worker stops waiting for its jobs', async () => {
    const { hold } = database();
    const runner = new JobRunner(silentLogger(), new RecordingReporter(), hold);
    const shutdown = new AbortController();
    const run = runner.run(notifyProcessor([], failure), job(), shutdown.signal);
    run.catch(() => undefined);
    await sleep(10);
    shutdown.abort(new WorkerShutdownError('worker shutdown deadline passed'));
    await expect(run).rejects.toBe(failure);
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
