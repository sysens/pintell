import {
  type AnyJobPayload,
  type QueueName,
  schedulerArgs,
  type ScheduleTuning,
} from '@pintell/jobs';
import type { Logger } from '@pintell/server-kit';
import type { JobSchedulerTemplateOptions, RepeatOptions } from 'bullmq';

import type { SchedulePlan } from './schedule-policy.js';

/** The two BullMQ `Queue` methods registration needs. */
export interface SchedulerQueue {
  upsertJobScheduler(
    schedulerId: string,
    repeat: Omit<RepeatOptions, 'key'>,
    template: { name: string; data: AnyJobPayload; opts: JobSchedulerTemplateOptions },
  ): Promise<object>;
  removeJobScheduler(schedulerId: string): Promise<boolean>;
}

export interface ScheduleSyncResult {
  readonly upserted: readonly string[];
  readonly removed: readonly string[];
}

/**
 * Applies a plan with `upsertJobScheduler` (idempotent: every replica may run
 * it at boot, and the scheduler id is stable, so no duplicate is ever created)
 * and `removeJobScheduler` for entries switched off and for the schedulers of
 * deleted jobs (`plan.retired`). `tunings` carry the
 * deployment's cadences and batch sizes; an upsert replaces a stored
 * scheduler's pattern, so a changed interval takes effect on the next boot.
 */
export async function applySchedulePlan(
  plan: SchedulePlan,
  queueFor: (queue: QueueName) => SchedulerQueue,
  logger: Logger,
  tunings: ReadonlyMap<string, ScheduleTuning> = new Map(),
): Promise<ScheduleSyncResult> {
  const upserted: string[] = [];
  for (const entry of plan.upsert) {
    const args = schedulerArgs(entry, tunings.get(entry.id));
    await queueFor(args.queue).upsertJobScheduler(args.schedulerId, args.repeat, {
      name: args.template.name,
      data: args.template.data,
      opts: args.template.opts,
    });
    upserted.push(args.schedulerId);
  }
  const removed: string[] = [];
  for (const entry of [...plan.remove, ...plan.retired]) {
    if (await queueFor(entry.queue).removeJobScheduler(entry.id)) {
      removed.push(entry.id);
    }
  }
  logger.info(
    {
      upserted,
      removed,
      disabled: plan.remove.map((entry) => entry.id),
      tuned: [...tunings.keys()].filter((id) => upserted.includes(id)),
    },
    'job schedulers registered',
  );
  return { upserted, removed };
}
