import { Inject, Injectable } from '@nestjs/common';
import {
  type ConsoleJob,
  type ConsoleJobState,
  ensureError,
  type JsonObject,
  jsonObjectSchema,
} from '@pintell/contracts';
import type { QueueName } from '@pintell/jobs';
import { withTimeout } from '@pintell/server-kit';
import { z } from 'zod';

import { serviceUnavailable } from '../../../common/errors/app-error.js';
import { QUEUES } from '../../../infrastructure/queue/queue-registry.js';

const JOB_TIMEOUT_MS = 3000;
const MAX_REASON_CHARS = 500;

/** BullMQ ids: our UUIDs, and scheduler-made ones such as `repeat:<key>:<millis>`. */
export const jobIdSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9:_-]{1,128}$/, 'Expected a job id');

/**
 * The part of a BullMQ `Job` read here; the registry's jobs satisfy it
 * structurally. `Result` is the queue's declared return type (the producer
 * registry declares none); the value is parsed, never trusted.
 */
export interface QueuedJobLike<Result> {
  readonly name: string;
  readonly data: object;
  readonly returnvalue: Result;
  readonly attemptsMade: number;
  readonly failedReason?: string | undefined;
  readonly timestamp: number;
  readonly finishedOn?: number | undefined;
  getState(): Promise<string>;
}

/** Each queue's `getJob`, as the `QUEUES` registry provides it. */
export type JobLookup<Result> = Readonly<
  Record<QueueName, { getJob(id: string): Promise<QueuedJobLike<Result> | undefined> }>
>;

/** The fields of a BullMQ job the console reads, whatever its payload. */
export interface JobSnapshot {
  readonly id: string;
  readonly queue: QueueName;
  readonly name: string;
  readonly state: ConsoleJobState;
  /** The job's data as queued: the action's own parameters. */
  readonly data: JsonObject | null;
  readonly result: JsonObject | null;
  readonly attemptsMade: number;
  readonly failedReason: string | null;
  readonly createdAt: number | null;
  readonly finishedAt: number | null;
}

/**
 * BullMQ's states as an operator reads them: a prioritised job or one waiting
 * on children has simply not started yet; `unknown` means it was trimmed.
 */
export function consoleJobState(state: string): ConsoleJobState {
  switch (state) {
    case 'waiting':
    case 'prioritized':
    case 'waiting-children':
      return 'waiting';
    case 'delayed':
    case 'active':
    case 'completed':
    case 'failed':
      return state;
    default:
      return 'missing';
  }
}

function isoOrNull(millis: number | null): string | null {
  return millis === null ? null : new Date(millis).toISOString();
}

export function toConsoleJob(queue: QueueName, id: string, job: JobSnapshot | null): ConsoleJob {
  if (job === null) {
    return {
      id,
      queue,
      name: null,
      state: 'missing',
      attemptsMade: 0,
      result: null,
      failedReason: null,
      createdAt: null,
      finishedAt: null,
    };
  }
  const reason = job.failedReason?.trim() ?? '';
  return {
    id,
    queue,
    name: job.name,
    state: job.state,
    attemptsMade: Math.max(0, Math.floor(job.attemptsMade)),
    result: job.result,
    failedReason: reason === '' ? null : reason.slice(0, MAX_REASON_CHARS),
    createdAt: isoOrNull(job.createdAt),
    finishedAt: isoOrNull(job.finishedAt),
  };
}

/** Reads one queued job: `GET /v1/console/jobs/:queue/:id` and the prune apply check. */
@Injectable()
export class JobStatusService<Result> {
  constructor(@Inject(QUEUES) private readonly queues: JobLookup<Result>) {}

  async job(queue: QueueName, id: string): Promise<ConsoleJob> {
    return toConsoleJob(queue, id, await this.snapshot(queue, id));
  }

  /** Null when BullMQ holds no such job (never queued, or trimmed after its retention). */
  async snapshot(queue: QueueName, id: string): Promise<JobSnapshot | null> {
    try {
      return await withTimeout(
        async () => {
          const job = await this.queues[queue].getJob(id);
          if (job === undefined) {
            return null;
          }
          const state = consoleJobState(await job.getState());
          // Both crossed Redis as JSON; a handler summary that is not an object is not shown.
          const data = jsonObjectSchema.safeParse(job.data);
          const result = jsonObjectSchema.safeParse(job.returnvalue);
          return {
            id,
            queue,
            name: job.name,
            state,
            data: data.success ? data.data : null,
            result: result.success ? result.data : null,
            attemptsMade: job.attemptsMade,
            failedReason: job.failedReason ?? null,
            createdAt: Number.isFinite(job.timestamp) ? job.timestamp : null,
            finishedAt: job.finishedOn ?? null,
          };
        },
        JOB_TIMEOUT_MS,
        `job ${queue}/${id}`,
      );
    } catch (error) {
      // Redis is the queue: without it there is nothing truthful to show.
      throw serviceUnavailable(ensureError(error));
    }
  }
}
