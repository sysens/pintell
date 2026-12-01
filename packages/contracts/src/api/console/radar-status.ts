import { z } from 'zod';

import { isoDateSchema, isoDateTimeSchema } from '../common.js';

const countSchema = z.number().int().nonnegative();

/**
 * Where the daily sweep stands against its schedule: `ran` since it was last
 * due, `waiting` (due, within the grace the queue may take to reach it),
 * `missed` (due longer than the grace and not logged), `never` (no sweep logged).
 */
export const RADAR_SWEEP_STATES = ['ran', 'waiting', 'missed', 'never'] as const;
export const radarSweepStateSchema = z.enum(RADAR_SWEEP_STATES);
export type RadarSweepState = z.infer<typeof radarSweepStateSchema>;

/** A `radar-project` job BullMQ holds as failed, newest first. */
export const radarJobFailureSchema = z.object({
  projectId: z.string().nullable(),
  reason: z.string().nullable(),
  failedAt: isoDateTimeSchema.nullable(),
});
export type RadarJobFailure = z.infer<typeof radarJobFailureSchema>;

/**
 * Stored results against the live World Bank notices or projects:
 * `current` under the rules the API serves, `outdated` under other rules
 * (served as pending until the next run), `missing` never computed.
 */
export const radarCoverageSchema = z.object({
  total: countSchema,
  current: countSchema,
  outdated: countSchema,
  missing: countSchema,
});
export type RadarCoverage = z.infer<typeof radarCoverageSchema>;

/** An ISR the radar could not use: `failed` to fetch, or fetched and `not_isr` to the parser. */
export const radarIsrProblemSchema = z.object({
  documentId: z.string(),
  projectId: z.string(),
  status: z.enum(['failed', 'not_isr']),
  error: z.string().nullable(),
  fetchedAt: isoDateTimeSchema,
});
export type RadarIsrProblem = z.infer<typeof radarIsrProblemSchema>;

/**
 * `GET /v1/console/radar` — whether the tender risk radar (docs/RADAR.md) is
 * healthy: the last daily sweep and what it left behind, how many results are
 * current, the ISRs it could not read, and the age of the sanctions list and
 * the Inspection Panel register it screens against.
 */
export const consoleRadarStatusSchema = z.object({
  checkedAt: isoDateTimeSchema,
  rulesVersion: z.number().int().positive(),
  sweep: z.object({
    /** When the daily sweep was last due by its schedule. */
    dueAt: isoDateTimeSchema,
    state: radarSweepStateSchema,
    last: z
      .object({
        startedAt: isoDateTimeSchema,
        queued: countSchema,
        panelRefreshed: z.boolean(),
      })
      .nullable(),
    /** World Bank projects the sweep visits now. */
    projects: countSchema,
    /** Of those, without a project radar computed since the last sweep began: queued or failed. */
    behind: countSchema.nullable(),
    /** `radar-project` jobs failed since the last sweep began; null when the queue could not be read. */
    failed: countSchema.nullable(),
    /** True when more failures exist than the console reads; `failed` is then a lower bound. */
    failedCapped: z.boolean(),
    recentFailures: z.array(radarJobFailureSchema).max(10),
  }),
  notices: radarCoverageSchema,
  projects: radarCoverageSchema,
  isr: z.object({
    parsed: countSchema,
    failed: countSchema,
    notIsr: countSchema,
    problems: z.array(radarIsrProblemSchema).max(20),
  }),
  sanctions: z.object({
    /** When the list was last confirmed current (`listConfirmedAt`); null without a list. */
    confirmedAt: isoDateTimeSchema.nullable(),
    listings: countSchema,
    freshDays: countSchema,
    /** Days the sanction checks still screen against it after today; negative once stopped. */
    daysLeft: z.number().int().nullable(),
    /** The first day the checks report a stale list instead of screening. */
    stopsOn: isoDateSchema.nullable(),
    stale: z.boolean(),
  }),
  panel: z.object({
    fetchedAt: isoDateTimeSchema.nullable(),
    cases: countSchema,
    /** Older than the daily sweep's refresh threshold (or empty): the weekly refresh is failing. */
    stale: z.boolean(),
  }),
  alerts: z.object({
    windowDays: z.number().int().positive(),
    /** `radar_signal` notifications written in the window, one per member. */
    notifications: countSchema,
    tenders: countSchema,
    organizations: countSchema,
  }),
});
export type ConsoleRadarStatus = z.infer<typeof consoleRadarStatusSchema>;
