import type { JsonObject } from '@pintell/contracts';
import {
  type JobName,
  type JobNameOf,
  jobNamesOf,
  type JobPayload,
  parseJobPayload,
  type QueueName,
  type RawJobData,
} from '@pintell/jobs';
import type { Logger } from '@pintell/server-kit';

/**
 * What a handler returns: a small JSON summary (counts, ids, a status) that
 * BullMQ keeps with the completed job for the console. Never a payload dump.
 */
export type JobResult = JsonObject;

/** Everything a handler knows about the job besides its payload. */
export interface JobContext {
  readonly queue: QueueName;
  readonly name: JobName;
  readonly jobId: string;
  /** The producer's request id (HTTP request or parent job); the job id when none was sent. */
  readonly requestId: string;
  /** 1-based attempt number. */
  readonly attempt: number;
  /** Child logger carrying queue, job, jobId, requestId and attempt on every line. */
  readonly log: Logger;
  /**
   * Aborted when BullMQ cancels the job or the process is shutting down past
   * its drain deadline. Long walks pass it to every upstream call.
   */
  readonly signal: AbortSignal;
}

/** Processes one job whose payload has already been validated. */
export type JobHandler<N extends JobName> = (
  payload: JobPayload<N>,
  context: JobContext,
) => Promise<JobResult>;

/** One handler for every job the queue carries; a missing one is a compile error. */
export type QueueHandlers<Q extends QueueName> = { readonly [N in JobNameOf<Q>]: JobHandler<N> };

/** A handler that parses its own payload, so the runner can dispatch on the job name alone. */
export type BoundHandler = (data: RawJobData, context: JobContext) => Promise<JobResult>;

/**
 * What a processor module provides under `queueProcessorToken(queue)`:
 * the queue and its handler map, keyed by BullMQ job name.
 */
export interface QueueProcessor {
  readonly queue: QueueName;
  readonly handlers: ReadonlyMap<string, BoundHandler>;
}

function bindHandler<N extends JobName>(name: N, handler: JobHandler<N>): BoundHandler {
  // parseJobPayload throws JobPayloadError, an UnrecoverableError: a malformed
  // payload fails at once instead of repeating the failure `attempts` times.
  return (data, context) => handler(parseJobPayload(name, data), context);
}

/** Builds a queue's processor from one typed handler per job name. */
export function queueProcessor<Q extends QueueName>(
  queue: Q,
  handlers: QueueHandlers<Q>,
): QueueProcessor {
  const bound = new Map<string, BoundHandler>();
  for (const name of jobNamesOf(queue)) {
    bound.set(name, bindHandler(name, handlers[name]));
  }
  return { queue, handlers: bound };
}

/**
 * The Nest token a processor module provides its `QueueProcessor` under:
 *
 *   providers: [IngestProcessor, { provide: queueProcessorToken('ingest'), useExisting: IngestProcessor }]
 */
export function queueProcessorToken(queue: QueueName): string {
  return `pintell.worker.processor.${queue}`;
}
