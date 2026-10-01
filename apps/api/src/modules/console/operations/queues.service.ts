import { Inject, Injectable } from '@nestjs/common';
import { type ConsoleQueues, ensureError, type QueueStats } from '@pintell/contracts';
import { QUEUE_NAMES, type QueueName } from '@pintell/jobs';
import { withTimeout } from '@pintell/server-kit';

import { serviceUnavailable } from '../../../common/errors/app-error.js';
import {
  type JobQueueInstance,
  QUEUES,
  type QueueRegistry,
} from '../../../infrastructure/queue/queue-registry.js';

const RECENT_FAILURES = 10;
const QUEUE_TIMEOUT_MS = 3000;
/** A failure reason is an error message; a runaway one (a dumped payload) is cut. */
const MAX_REASON_CHARS = 500;

/** The fields of a BullMQ `Job` the console shows. */
export interface FailedJobView {
  readonly id: string | undefined;
  readonly name: string;
  readonly failedReason: string | undefined;
  readonly attemptsMade: number;
  readonly finishedOn: number | undefined;
  readonly processedOn: number | undefined;
}

function count(counts: Readonly<Record<string, number>>, state: string): number {
  const value = counts[state];
  return value !== undefined && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * One queue in the contract's shape. `waiting` includes prioritised jobs:
 * BullMQ keeps them in a separate list, but to an operator both are "not
 * started yet". Failures without an id (never persisted) are skipped.
 */
export function toQueueStats(
  name: string,
  paused: boolean,
  counts: Readonly<Record<string, number>>,
  failed: readonly FailedJobView[],
): QueueStats {
  return {
    name,
    paused,
    counts: {
      waiting: count(counts, 'waiting') + count(counts, 'prioritized'),
      active: count(counts, 'active'),
      delayed: count(counts, 'delayed'),
      failed: count(counts, 'failed'),
      completed: count(counts, 'completed'),
    },
    recentFailures: failed.flatMap((job) => {
      if (job.id === undefined || job.id === '') {
        return [];
      }
      const failedAt = job.finishedOn ?? job.processedOn;
      const reason = job.failedReason?.trim() ?? '';
      return [
        {
          jobId: job.id,
          name: job.name,
          failedReason: reason === '' ? null : reason.slice(0, MAX_REASON_CHARS),
          attemptsMade: Math.max(0, Math.floor(job.attemptsMade)),
          failedAt: failedAt === undefined ? null : new Date(failedAt).toISOString(),
        },
      ];
    }),
  };
}

/** `GET /v1/console/queues`: depth and recent failures of every BullMQ queue. */
@Injectable()
export class QueuesService {
  constructor(@Inject(QUEUES) private readonly queues: QueueRegistry) {}

  async stats(now: Date = new Date()): Promise<ConsoleQueues> {
    try {
      const queues = await Promise.all(QUEUE_NAMES.map((name) => this.queueStats(name)));
      return { checkedAt: now.toISOString(), queues };
    } catch (error) {
      // Redis is the queue: without it there is nothing truthful to show.
      throw serviceUnavailable(ensureError(error));
    }
  }

  private queueStats(name: QueueName): Promise<QueueStats> {
    const queue: JobQueueInstance = this.queues[name];
    return withTimeout(
      async () => {
        const [counts, paused, failed] = await Promise.all([
          queue.getJobCounts('waiting', 'prioritized', 'active', 'delayed', 'failed', 'completed'),
          queue.isPaused(),
          queue.getFailed(0, RECENT_FAILURES - 1),
        ]);
        return toQueueStats(
          name,
          paused,
          counts,
          failed.map((job) => ({
            id: job.id,
            name: job.name,
            failedReason: job.failedReason,
            attemptsMade: job.attemptsMade,
            finishedOn: job.finishedOn,
            processedOn: job.processedOn,
          })),
        );
      },
      QUEUE_TIMEOUT_MS,
      `queue ${name} stats`,
    );
  }
}
