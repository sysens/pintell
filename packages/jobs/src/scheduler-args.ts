import type { JobSchedulerTemplateOptions, RepeatOptions } from 'bullmq';

import { QUEUE_POLICIES, type QueueName } from './queues.js';
import type { AnyRecurringSchedule } from './schedules.js';
import { type AnyJobPayload, JOB_DEFINITIONS, type JobName } from './types.js';

export interface SchedulerArgs {
  readonly queue: QueueName;
  readonly schedulerId: string;
  readonly repeat: Omit<RepeatOptions, 'key'>;
  readonly template: {
    readonly name: JobName;
    readonly data: AnyJobPayload;
    readonly opts: JobSchedulerTemplateOptions;
  };
}

/** A deployment's departures from one schedule (legacy `*_INTERVAL_MINUTES`, batch sizes). */
export interface ScheduleTuning {
  readonly pattern?: string;
  /**
   * Batch sizes by payload field (`limit`, `fetchLimit`), each validated by
   * the job's own schema.
   */
  readonly sizes?: Readonly<Record<string, number>>;
}

/**
 * The arguments of `queue.upsertJobScheduler(schedulerId, repeat, template)`
 * for one schedule: payload validated and defaulted, retry policy applied.
 * A size for a field the job does not have is a configuration error, not a
 * silently stripped key.
 */
export function schedulerArgs(
  entry: AnyRecurringSchedule,
  tuning: ScheduleTuning = {},
): SchedulerArgs {
  const definition = JOB_DEFINITIONS[entry.job];
  const sizes = tuning.sizes ?? {};
  const defaults = definition.payload.parse(entry.payload);
  for (const field of Object.keys(sizes)) {
    if (!(field in defaults)) {
      throw new RangeError(`Schedule "${entry.id}" has no batch size "${field}" to tune`);
    }
  }
  const payload = { ...entry.payload, ...sizes };
  return {
    queue: entry.queue,
    schedulerId: entry.id,
    repeat: { pattern: tuning.pattern ?? entry.pattern, tz: entry.tz },
    template: {
      name: entry.job,
      data: definition.payload.parse(payload),
      opts: { ...QUEUE_POLICIES[entry.queue].defaultJobOptions, ...definition.overrides },
    },
  };
}
