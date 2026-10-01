import { Inject, Injectable } from '@nestjs/common';
import { ensureError } from '@pintell/contracts';
import {
  bindQueue,
  enqueue,
  type EnqueuedJob,
  enqueueMany,
  type EnqueueOptions,
  type JobInput,
  type JobNameOf,
  type QueueName,
} from '@pintell/jobs';
import { ZodError } from 'zod';

import { AppError } from '../../common/errors/app-error.js';
import { QUEUES, type QueueRegistry } from './queue-registry.js';

/**
 * Typed producer for every job in @pintell/jobs:
 *
 *   await jobs.enqueue('extract', 'extract-notice', { noticeId }, { requestId: request.id });
 *
 * The queue name is part of the call so the compiler only accepts that queue's jobs.
 * Payloads are validated against the job schema before anything reaches Redis, and
 * identical pending work is deduplicated (`deduplicated: true` in the result).
 */
@Injectable()
export class JobsService {
  constructor(@Inject(QUEUES) private readonly queues: QueueRegistry) {}

  async enqueue<Queue extends QueueName, Name extends JobNameOf<Queue>>(
    queue: Queue,
    name: Name,
    input: JobInput<Name>,
    options: EnqueueOptions = {},
  ): Promise<EnqueuedJob> {
    try {
      return await enqueue(bindQueue(this.queues[queue], queue), name, input, options);
    } catch (error) {
      throw dispatchFailure(ensureError(error));
    }
  }

  async enqueueMany<Queue extends QueueName, Name extends JobNameOf<Queue>>(
    queue: Queue,
    name: Name,
    inputs: readonly JobInput<Name>[],
    options: EnqueueOptions = {},
  ): Promise<EnqueuedJob[]> {
    try {
      return await enqueueMany(bindQueue(this.queues[queue], queue), name, inputs, options);
    } catch (error) {
      throw dispatchFailure(ensureError(error));
    }
  }
}

/**
 * An invalid payload is a producer bug and stays a 500; anything else is Redis being
 * unreachable, which the client may retry (`task_dispatch_failed`, 503).
 */
function dispatchFailure(error: Error): Error {
  if (error instanceof ZodError) {
    return error;
  }
  return new AppError('task_dispatch_failed', 503, undefined, {
    cause: error,
    retryAfterSeconds: 5,
  });
}
