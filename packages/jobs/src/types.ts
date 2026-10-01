import type { JsonValue } from '@pintell/contracts';
import type { z } from 'zod';

import type { QueueName } from './queues.js';
import { JOBS, type JobOverrides } from './registry.js';

type Jobs = typeof JOBS;

/** Every job name the worker processes. */
export type JobName = keyof Jobs;

/** What a consumer receives after parsing (defaults applied, layers normalised). */
export type JobPayload<Name extends JobName> = z.output<Jobs[Name]['payload']>;

/** What a producer may pass (defaults optional). */
export type JobInput<Name extends JobName> = z.input<Jobs[Name]['payload']>;

/** The queue a job name belongs to. */
export type JobQueueOf<Name extends JobName> = Jobs[Name]['queue'];

/** The job names a queue carries. */
export type JobNameOf<Queue extends QueueName> = {
  [Name in JobName]: Jobs[Name]['queue'] extends Queue ? Name : never;
}[JobName];

/** Union of every parsed payload, i.e. what sits in Redis as job data. */
export type AnyJobPayload = { [Name in JobName]: JobPayload<Name> }[JobName];

/**
 * Raw job data as a consumer gets it from BullMQ: JSON that went through
 * Redis, or (in tests and in-process callers) an already-typed payload.
 */
export type RawJobData = JsonValue | AnyJobPayload;

/** A job definition seen through its name, so generic code keeps the payload type. */
export interface ResolvedJobDefinition<Name extends JobName> {
  readonly queue: JobQueueOf<Name>;
  readonly payload: z.ZodType<JobPayload<Name>, JobInput<Name>>;
  readonly dedupe: (payload: JobPayload<Name>) => readonly string[];
  readonly overrides?: JobOverrides;
}

/**
 * The registry typed per name. Indexing it with a generic `Name` yields that
 * job's own definition, which the raw `JOBS` object cannot express.
 */
export const JOB_DEFINITIONS: { readonly [Name in JobName]: ResolvedJobDefinition<Name> } = JOBS;

export function isJobName(value: string): value is JobName {
  return Object.hasOwn(JOBS, value);
}

export const JOB_NAMES: readonly JobName[] = Object.freeze(Object.keys(JOBS).filter(isJobName));

/** The job names routed to `queue`, in registry order. */
export function jobNamesOf<Queue extends QueueName>(queue: Queue): readonly JobNameOf<Queue>[] {
  return JOB_NAMES.filter((name): name is JobNameOf<Queue> => JOBS[name].queue === queue);
}
