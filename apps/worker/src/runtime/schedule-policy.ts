import {
  AGGREGATE_JOBS,
  type AnyRecurringSchedule,
  type QueueName,
  RECURRING_SCHEDULES,
  RETIRED_SCHEDULERS,
  type RetiredScheduler,
  type ScheduleFeature,
} from '@pintell/jobs';

import type { FeatureFlags } from '../config/env.js';

/** What the scheduler registration will do, decided without touching Redis. */
export interface SchedulePlan {
  readonly upsert: readonly AnyRecurringSchedule[];
  readonly remove: readonly AnyRecurringSchedule[];
  /** Schedulers of deleted jobs, removed so a registration left in Redis stops firing. */
  readonly retired: readonly RetiredScheduler[];
}

/** The flag that pays for a schedule, or null when nothing may switch it on. */
function paidFlag(feature: ScheduleFeature, flags: FeatureFlags): boolean {
  switch (feature) {
    case 'enrichment':
      return flags.enrichmentAi;
    case 'extraction':
      return flags.extraction;
    case 'indexing':
      return flags.indexing;
    case 'sync':
    case 'backfill':
    case 'harvest':
    case 'fx':
    case 'alerts':
    case 'cache':
    case 'quota':
    case 'mirror':
    case 'radar':
      // A paid entry in an area with no spending switch stays off: turning on
      // a paid path must be a decision somebody typed, never a default.
      return false;
  }
}

/** The per-area switch (legacy `*_ENABLED` settings). */
function areaFlag(entry: AnyRecurringSchedule, flags: FeatureFlags): boolean {
  switch (entry.feature) {
    case 'sync':
      if (entry.job === 'sync-adb') {
        return flags.adbSync;
      }
      if (entry.job === 'sync-ebrd') return flags.ebrdSync;
      return entry.job === 'sync-aiib' ? flags.aiibSync : true;
    case 'backfill':
      return flags.backfill;
    case 'harvest':
      return flags.harvest;
    case 'extraction':
      return flags.extraction;
    case 'indexing':
      return flags.indexing;
    case 'mirror':
      return flags.mirror !== 'off';
    case 'radar':
      return flags.radar;
    case 'enrichment':
    case 'fx':
    case 'alerts':
    case 'cache':
    case 'quota':
      return true;
  }
}

/**
 * Pintell's own aggregation stops as one (`INGEST_ENABLED=false`, required by
 * the mirror's write mode), whatever the per-area switches say.
 */
function ingestFlag(entry: AnyRecurringSchedule, flags: FeatureFlags): boolean {
  return flags.ingest || !AGGREGATE_JOBS.has(entry.job);
}

export function isScheduleEnabled(entry: AnyRecurringSchedule, flags: FeatureFlags): boolean {
  return (
    ingestFlag(entry, flags) &&
    areaFlag(entry, flags) &&
    (!entry.paid || paidFlag(entry.feature, flags))
  );
}

/**
 * Which schedulers this process registers and which it removes.
 *
 * Only the process that consumes a schedule's queue touches it, so a worker
 * group never registers work it cannot run; a disabled entry is removed, so
 * switching a flag off stops the schedule instead of leaving the last
 * registration firing forever. With SCHEDULES_ENABLED off nothing is touched
 * at all: one replica started without schedules must not delete the ones
 * every other replica relies on. A deleted job's scheduler (`RETIRED_SCHEDULERS`)
 * is removed by the process that consumes its queue.
 */
export function planSchedules(
  queues: readonly QueueName[],
  flags: FeatureFlags,
  entries: readonly AnyRecurringSchedule[] = RECURRING_SCHEDULES,
  retired: readonly RetiredScheduler[] = RETIRED_SCHEDULERS,
): SchedulePlan {
  if (!flags.schedules) {
    return { upsert: [], remove: [], retired: [] };
  }
  const consumed = new Set(queues);
  const mine = entries.filter((entry) => consumed.has(entry.queue));
  return {
    upsert: mine.filter((entry) => isScheduleEnabled(entry, flags)),
    remove: mine.filter((entry) => !isScheduleEnabled(entry, flags)),
    retired: retired.filter((entry) => consumed.has(entry.queue)),
  };
}
