import { setTimeout as delay } from 'node:timers/promises';

import { ensureError } from '@pintell/contracts';
import { type RawJobData, workerOptions } from '@pintell/jobs';
import type { Logger } from '@pintell/server-kit';
import { Worker } from 'bullmq';
import type { Redis } from 'ioredis';

import type { JobResult, QueueProcessor } from './handler.js';
import { WorkerShutdownError } from './interruptions.js';
import type { JobRunner } from './job-runner.js';

/** After the drain deadline, aborted handlers get this long to record their state and return. */
const ABORT_GRACE_MS = 5000;

/** How a stop ended: every job finished, handlers stopped on the abort, or they were left running. */
export type StopOutcome = 'drained' | 'aborted' | 'abandoned';

/** True when `work` settles within `ms`; its rejection is reported to `onError`, never thrown. */
export async function settlesWithin(
  work: Promise<void>,
  ms: number,
  onError: (error: Error) => void,
): Promise<boolean> {
  const timer = new AbortController();
  const settled = work.then(
    () => true,
    (caught: Error) => {
      onError(ensureError(caught));
      return true;
    },
  );
  const expired = delay(ms, false, { signal: timer.signal }).catch(() => false);
  try {
    return await Promise.race([settled, expired]);
  } finally {
    timer.abort();
  }
}

/**
 * One BullMQ `Worker` per consumed queue, with the queue's concurrency from
 * `workerOptions`. Workers share the queue-worker connection; BullMQ
 * duplicates it for its blocking reads and leaves the shared one to us.
 */
export class QueueConsumer {
  readonly #workers: Worker<RawJobData, JobResult>[] = [];
  readonly #shutdown = new AbortController();

  constructor(
    private readonly connection: Redis,
    private readonly runner: JobRunner,
    private readonly logger: Logger,
  ) {}

  start(processors: readonly QueueProcessor[]): void {
    for (const processor of processors) {
      const worker = new Worker<RawJobData, JobResult>(
        processor.queue,
        (job, token, signal) => this.runner.run(processor, job, this.#signalFor(signal), token),
        { connection: this.connection, ...workerOptions(processor.queue) },
      );
      worker.on('error', (error: Error) => {
        this.logger.error({ err: error, queue: processor.queue }, 'queue worker error');
      });
      worker.on('stalled', (jobId: string) => {
        // A stalled job was active on a process that died or froze; BullMQ
        // puts it back. Seen repeatedly, a handler blocks the event loop.
        this.logger.warn({ queue: processor.queue, jobId }, 'job stalled and was requeued');
      });
      this.#workers.push(worker);
    }
  }

  /** Every worker running and the shared connection ready. */
  healthy(): boolean {
    return (
      this.#workers.length > 0 &&
      this.connection.status === 'ready' &&
      this.#workers.every((worker) => worker.isRunning())
    );
  }

  /**
   * Stops taking jobs and waits for the active ones. Past `timeoutMs` the
   * shared abort signal fires so cooperative handlers stop and record their
   * progress; anything still running after the grace is left to BullMQ's
   * stalled-job recovery on another process, not killed mid-write.
   */
  async stop(timeoutMs: number): Promise<StopOutcome> {
    const report = (error: Error): void => {
      this.logger.error({ err: error }, 'queue worker failed to close');
    };
    const closing = Promise.all(this.#workers.map((worker) => worker.close())).then(() => {
      this.#workers.length = 0;
    });
    if (await settlesWithin(closing, timeoutMs, report)) {
      return 'drained';
    }
    this.#shutdown.abort(new WorkerShutdownError('worker shutdown deadline passed'));
    return (await settlesWithin(closing, ABORT_GRACE_MS, () => undefined))
      ? 'aborted'
      : 'abandoned';
  }

  #signalFor(jobSignal: AbortSignal | undefined): AbortSignal {
    return jobSignal === undefined
      ? this.#shutdown.signal
      : AbortSignal.any([jobSignal, this.#shutdown.signal]);
  }
}
