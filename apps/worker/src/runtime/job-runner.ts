import { ensureError } from '@pintell/contracts';
import { isJobName, type QueueName, type RawJobData } from '@pintell/jobs';
import type { Logger } from '@pintell/server-kit';
import { DelayedError, UnrecoverableError } from 'bullmq';
import { z } from 'zod';

import type { ErrorReporter } from '../infra/error-reporter.js';
import {
  databaseAnswers,
  type DatabasePing,
  type HoldPauses,
  untilDatabaseAnswers,
} from './database-hold.js';
import type { JobResult, QueueProcessor } from './handler.js';
import { abortedByShutdown, DeferJob } from './interruptions.js';

/** A job name this queue has no handler for: a producer bug or a release mismatch. */
export class UnknownJobError extends UnrecoverableError {
  override readonly name = 'UnknownJobError';

  constructor(queue: QueueName, jobName: string) {
    super(`Queue "${queue}" has no handler for job "${jobName}".`);
  }
}

/** The part of a BullMQ `Job` the runner reads. */
export interface RunnableJob {
  readonly id?: string | undefined;
  readonly name: string;
  readonly data: RawJobData;
  /** Attempts already made before this one. */
  readonly attemptsMade: number;
  readonly opts: { readonly attempts?: number | undefined };
  /** BullMQ's own: back to the delayed set until `timestamp`, without spending an attempt. */
  readonly moveToDelayed?: (timestamp: number, token?: string) => Promise<void>;
}

const requestIdSchema = z.object({ requestId: z.string().trim().min(1).max(128) });

/** The request id carried in the raw data, read before the payload is validated. */
export function requestIdOf(data: RawJobData): string | null {
  const parsed = requestIdSchema.safeParse(data);
  return parsed.success ? parsed.data.requestId : null;
}

/**
 * Runs one job through its queue's handler map: fails fast on an unknown
 * name, gives the handler a child logger carrying the request id, and on
 * failure logs and reports to Sentry with the job's context before rethrowing
 * so BullMQ applies the retry policy. A handler that defers (`DeferJob`) is
 * moved back to the delayed set instead: not a failure, not an attempt. With a
 * `database` given, a job that failed while the database does not answer keeps
 * its slot until it does (database-hold.ts).
 */
export class JobRunner {
  constructor(
    private readonly logger: Logger,
    private readonly reporter: ErrorReporter,
    private readonly database?: { readonly ping: DatabasePing; readonly pauses?: HoldPauses },
  ) {}

  async run(
    processor: QueueProcessor,
    job: RunnableJob,
    signal: AbortSignal,
    token?: string,
  ): Promise<JobResult> {
    const { queue } = processor;
    const jobId = job.id ?? 'unassigned';
    const requestId = requestIdOf(job.data) ?? jobId;
    const attempt = job.attemptsMade + 1;
    const log = this.logger.child({ queue, job: job.name, jobId, requestId, attempt });
    const started = performance.now();
    const elapsed = (): number => Math.round(performance.now() - started);
    try {
      const handler = processor.handlers.get(job.name);
      if (handler === undefined || !isJobName(job.name)) {
        throw new UnknownJobError(queue, job.name);
      }
      log.debug('job started');
      const context = { queue, name: job.name, jobId, requestId, attempt, log, signal };
      const result = await handler(job.data, context);
      log.info({ durationMs: elapsed(), result }, 'job completed');
      return result;
    } catch (caught) {
      const error = ensureError(caught);
      if (error instanceof DeferJob && job.moveToDelayed !== undefined) {
        await job.moveToDelayed(Date.now() + error.delayMs, token);
        log.info({ delayMs: error.delayMs, reason: error.message }, 'job deferred');
        throw new DelayedError();
      }
      const final = error instanceof UnrecoverableError || attempt >= (job.opts.attempts ?? 1);
      if (abortedByShutdown(signal)) {
        // A deploy, not a bug: the retry policy picks the job up on the next process.
        log.warn({ err: error, durationMs: elapsed(), final }, 'job cut off by shutdown');
        throw error;
      }
      log.error({ err: error, durationMs: elapsed(), final }, 'job failed');
      this.reporter.captureJobFailure(error, {
        queue,
        job: job.name,
        jobId,
        requestId,
        attempt,
        final,
      });
      await this.#holdWhileDatabaseIsDown(log, signal);
      throw error;
    }
  }

  async #holdWhileDatabaseIsDown(log: Logger, signal: AbortSignal): Promise<void> {
    if (this.database === undefined || (await databaseAnswers(this.database.ping))) {
      return;
    }
    log.warn('database unreachable: holding this job slot until it answers');
    const started = performance.now();
    const answered = await untilDatabaseAnswers(this.database.ping, signal, this.database.pauses);
    const heldMs = Math.round(performance.now() - started);
    log.info({ heldMs, answered }, 'job slot released');
  }
}
