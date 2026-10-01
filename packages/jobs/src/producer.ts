import type { BulkJobOptions, JobsOptions } from 'bullmq';
import { randomUUID } from 'node:crypto';

import { deduplicationId } from './dedupe.js';
import { QUEUE_POLICIES, type QueueName } from './queues.js';
import {
  type AnyJobPayload,
  JOB_DEFINITIONS,
  type JobInput,
  type JobName,
  type JobNameOf,
} from './types.js';

/** What `add`/`addBulk` hand back; a BullMQ `Job` satisfies it. */
export interface AddedJob {
  readonly id?: string | undefined;
}

/**
 * The part of a BullMQ `Queue` a producer uses. Structural, so the queue Nest
 * injects (`@InjectQueue`) and a test double both fit.
 */
export interface QueueLike {
  readonly name: string;
  add(name: string, data: AnyJobPayload, opts?: JobsOptions): Promise<AddedJob>;
  addBulk(
    jobs: { name: string; data: AnyJobPayload; opts?: BulkJobOptions }[],
  ): Promise<AddedJob[]>;
}

/** A queue bound to its name, so `enqueue` only accepts that queue's jobs. */
export interface JobQueue<Queue extends QueueName> {
  readonly name: Queue;
  readonly queue: QueueLike;
}

export interface EnqueueOptions {
  /** Request id of the HTTP call or parent job, carried into the job's logs. */
  readonly requestId?: string;
  readonly delayMs?: number;
  /** BullMQ priority: 1 is highest; omitted means FIFO ahead of prioritised jobs. */
  readonly priority?: number;
  /**
   * Set to false only when the same work must run again although an identical
   * job is still waiting (rare: an operator re-run after fixing data mid-flight).
   */
  readonly deduplicate?: boolean;
}

export interface EnqueuedJob {
  readonly id: string;
  readonly queue: QueueName;
  readonly name: JobName;
  /**
   * True when no new job was created: an identical job was waiting (this
   * request is covered by it) or running (a follow-up run is queued after it).
   */
  readonly deduplicated: boolean;
}

interface PreparedJob {
  readonly name: JobName;
  readonly data: AnyJobPayload;
  readonly opts: JobsOptions;
}

/**
 * Binds a queue instance to the queue name it must carry. Throws when they
 * differ: a job on the wrong queue is never processed, and nothing else would
 * notice.
 */
export function bindQueue<Queue extends QueueName>(queue: QueueLike, name: Queue): JobQueue<Queue> {
  if (queue.name !== name) {
    throw new Error(`Queue "${queue.name}" cannot be bound as "${name}".`);
  }
  return { name, queue };
}

function prepare<Name extends JobName>(
  name: Name,
  input: JobInput<Name>,
  options: EnqueueOptions,
): PreparedJob {
  const definition = JOB_DEFINITIONS[name];
  const data = definition.payload.parse(
    options.requestId === undefined ? input : { ...input, requestId: options.requestId },
  );
  const opts: JobsOptions = {
    ...QUEUE_POLICIES[definition.queue].defaultJobOptions,
    ...definition.overrides,
    // A fresh id per request lets `enqueue` tell a deduplicated add (BullMQ
    // answers with the existing job's id) from a new job.
    jobId: randomUUID(),
  };
  if (options.delayMs !== undefined) {
    opts.delay = options.delayMs;
  }
  if (options.priority !== undefined) {
    opts.priority = options.priority;
  }
  if (options.deduplicate !== false) {
    // keepLastIfActive: a request that arrives while the identical job is
    // already running (a new document during extraction) queues one follow-up
    // run instead of being dropped, so the result always reflects the latest
    // state. At most one job per id waits and one runs.
    opts.deduplication = { id: deduplicationId(name, data), keepLastIfActive: true };
  }
  return { name, data, opts };
}

function settle(queue: QueueName, prepared: PreparedJob, added: AddedJob): EnqueuedJob {
  if (added.id === undefined) {
    throw new Error(`Queue "${queue}" returned no id for job "${prepared.name}".`);
  }
  return {
    id: added.id,
    queue,
    name: prepared.name,
    deduplicated: added.id !== prepared.opts.jobId,
  };
}

/**
 * Validates the payload against the job's schema and adds it with the
 * queue's retry policy, the job's overrides and its deduplication id.
 * Throws a ZodError for an invalid payload: that is a producer bug.
 */
export async function enqueue<Queue extends QueueName, Name extends JobNameOf<Queue>>(
  target: JobQueue<Queue>,
  name: Name,
  input: JobInput<Name>,
  options: EnqueueOptions = {},
): Promise<EnqueuedJob> {
  const prepared = prepare(name, input, options);
  const added = await target.queue.add(prepared.name, prepared.data, prepared.opts);
  return settle(target.name, prepared, added);
}

/**
 * Adds many jobs of one kind in a single round trip: the fan-out after a sweep
 * (one `fetch-document` per discovered link, one `extract-notice` per new notice).
 */
export async function enqueueMany<Queue extends QueueName, Name extends JobNameOf<Queue>>(
  target: JobQueue<Queue>,
  name: Name,
  inputs: readonly JobInput<Name>[],
  options: EnqueueOptions = {},
): Promise<EnqueuedJob[]> {
  if (inputs.length === 0) {
    return [];
  }
  const prepared = inputs.map((input) => prepare(name, input, options));
  const added = await target.queue.addBulk(
    prepared.map((job) => ({ name: job.name, data: job.data, opts: job.opts })),
  );
  return prepared.map((job, index) => {
    const result = added[index];
    if (result === undefined) {
      throw new Error(`Queue "${target.name}" acknowledged fewer jobs than were sent.`);
    }
    return settle(target.name, job, result);
  });
}
