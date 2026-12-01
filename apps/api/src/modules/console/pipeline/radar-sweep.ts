import type { RadarJobFailure, RadarSweepState } from '@pintell/contracts';
import { RECURRING_SCHEDULES } from '@pintell/jobs';
import { z } from 'zod';

const DAY_MS = 86_400_000;
/** How long the `enrich` queue may take to reach a due sweep before it counts as missed. */
export const SWEEP_GRACE_MS = 2 * 3_600_000;
/** The API and the worker read different clocks; a sweep this early still counts. */
const CLOCK_SKEW_MS = 5 * 60_000;
const MAX_REASON_CHARS = 300;

const DAILY_UTC = /^(\d{1,2}) (\d{1,2}) \* \* \*$/u;

/**
 * The last instant the daily `radar-sweep` schedule fired at or before `now`,
 * read from the schedule the worker registers (`@pintell/jobs`), so a retimed
 * sweep moves the console with it. Only a daily UTC cron is understood.
 */
export function lastSweepDue(now: Date): Date {
  // Every recurring schedule runs in UTC (`RecurringSchedule.tz`).
  const pattern = RECURRING_SCHEDULES.find((item) => item.id === 'radar-sweep')?.pattern;
  const match = pattern === undefined ? null : DAILY_UTC.exec(pattern);
  if (match === null) {
    throw new Error(`the radar-sweep schedule is not a daily UTC cron: ${String(pattern)}`);
  }
  const due = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    Number(match[2]),
    Number(match[1]),
  );
  return new Date(due > now.getTime() ? due - DAY_MS : due);
}

/** Whether the sweep ran since it was last due, by the log the worker writes. */
export function sweepState(lastStart: Date | null, dueAt: Date, now: Date): RadarSweepState {
  if (lastStart === null) {
    return 'never';
  }
  if (lastStart.getTime() >= dueAt.getTime() - CLOCK_SKEW_MS) {
    return 'ran';
  }
  return now.getTime() - dueAt.getTime() > SWEEP_GRACE_MS ? 'missed' : 'waiting';
}

/** The part of a failed BullMQ job read here; the registry's jobs satisfy it. */
export interface FailedJobLike {
  readonly name: string;
  readonly data: object;
  readonly failedReason?: string | undefined;
  readonly finishedOn?: number | undefined;
  readonly processedOn?: number | undefined;
}

export interface RadarFailures {
  readonly failed: number;
  readonly capped: boolean;
  readonly recent: RadarJobFailure[];
}

const projectPayloadSchema = z.object({ projectId: z.string() });

/**
 * The `radar-project` failures among `jobs` (a queue's failed set, newest
 * first, at most `scanned` of them) that failed at or after `since`. When the
 * whole scan is newer than `since`, older ones were not read: `capped`.
 */
export function radarFailuresSince(
  jobs: readonly FailedJobLike[],
  since: Date,
  scanned: number,
  shown: number,
): RadarFailures {
  const failedAt = (job: FailedJobLike): number | null => job.finishedOn ?? job.processedOn ?? null;
  const recent = jobs.filter((job) => {
    const at = failedAt(job);
    return job.name === 'radar-project' && at !== null && at >= since.getTime();
  });
  const oldest = jobs.at(-1);
  const oldestAt = oldest === undefined ? null : failedAt(oldest);
  return {
    failed: recent.length,
    capped: jobs.length >= scanned && oldestAt !== null && oldestAt >= since.getTime(),
    recent: recent.slice(0, shown).map((job) => {
      const payload = projectPayloadSchema.safeParse(job.data);
      const reason = job.failedReason?.trim() ?? '';
      const at = failedAt(job);
      return {
        projectId: payload.success ? payload.data.projectId : null,
        reason: reason === '' ? null : reason.slice(0, MAX_REASON_CHARS),
        failedAt: at === null ? null : new Date(at).toISOString(),
      };
    }),
  };
}
