import type { JsonObject } from '@pintell/contracts';
import {
  type AnyJobPayload,
  bindQueue,
  enqueue,
  enqueueMany,
  type EnqueuedJob,
  type EnqueueOptions,
  type JobInput,
  type JobNameOf,
  type JobQueue,
  type QueueName,
  queueOptions,
} from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';

import { REDIS_QUEUE } from './tokens.js';

/**
 * Typed enqueue across every queue — how processors chain work (a sync queues
 * extraction, a harvest queues indexing). Payloads are validated against the
 * job's schema and deduplicated by `@pintell/jobs`, so a producer can only
 * queue known jobs, on their own queue, with valid data.
 */
export abstract class JobProducer {
  abstract enqueue<Q extends QueueName, N extends JobNameOf<Q>>(
    queue: Q,
    name: N,
    input: JobInput<N>,
    options?: EnqueueOptions,
  ): Promise<EnqueuedJob>;

  abstract enqueueMany<Q extends QueueName, N extends JobNameOf<Q>>(
    queue: Q,
    name: N,
    inputs: readonly JobInput<N>[],
    options?: EnqueueOptions,
  ): Promise<EnqueuedJob[]>;
}

export type WorkerQueue = Queue<AnyJobPayload, JsonObject>;

/** The BullMQ-backed producer. Queues are opened on first use and closed at shutdown. */
@Injectable()
export class JobsService extends JobProducer {
  readonly #queues = new Map<QueueName, WorkerQueue>();

  constructor(@Inject(REDIS_QUEUE) private readonly connection: Redis) {
    super();
  }

  /** The queue named `name` (also used to register job schedulers). */
  queue(name: QueueName): WorkerQueue {
    const existing = this.#queues.get(name);
    if (existing !== undefined) {
      return existing;
    }
    const created: WorkerQueue = new Queue(name, {
      connection: this.connection,
      ...queueOptions(name),
    });
    this.#queues.set(name, created);
    return created;
  }

  enqueue<Q extends QueueName, N extends JobNameOf<Q>>(
    queue: Q,
    name: N,
    input: JobInput<N>,
    options: EnqueueOptions = {},
  ): Promise<EnqueuedJob> {
    return enqueue(this.#bound(queue), name, input, options);
  }

  enqueueMany<Q extends QueueName, N extends JobNameOf<Q>>(
    queue: Q,
    name: N,
    inputs: readonly JobInput<N>[],
    options: EnqueueOptions = {},
  ): Promise<EnqueuedJob[]> {
    return enqueueMany(this.#bound(queue), name, inputs, options);
  }

  /** Closes every opened queue; the shared connection is closed by the shutdown sequence. */
  async close(): Promise<void> {
    const queues = [...this.#queues.values()];
    this.#queues.clear();
    await Promise.all(queues.map((queue) => queue.close()));
  }

  #bound<Q extends QueueName>(name: Q): JobQueue<Q> {
    return bindQueue(this.queue(name), name);
  }
}
