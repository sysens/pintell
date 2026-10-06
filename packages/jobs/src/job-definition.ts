import type { BackoffOptions } from 'bullmq';
import type { z } from 'zod';

import type { QueueName } from './queues.js';

export interface JobOverrides {
  readonly attempts?: number;
  readonly backoff?: BackoffOptions;
}

export interface JobDefinition<Queue extends QueueName, Payload extends z.ZodObject> {
  readonly queue: Queue;
  readonly payload: Payload;
  /**
   * The parts that make two requests "the same work". Everything else in the
   * payload (trigger, reason, request id) is bookkeeping and never splits a
   * duplicate into two runs.
   */
  readonly dedupe: (payload: z.output<Payload>) => readonly string[];
  readonly overrides?: JobOverrides;
}

/** Identity helper that keeps the queue literal and types `dedupe` from the schema. */
export function defineJob<const Queue extends QueueName, Payload extends z.ZodObject>(
  definition: JobDefinition<Queue, Payload>,
): JobDefinition<Queue, Payload> {
  return definition;
}
