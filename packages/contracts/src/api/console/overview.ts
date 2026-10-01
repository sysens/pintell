import { z } from 'zod';

import { syncRunStatusSchema } from '../../enums/platform.js';
import { syncedSourceSchema } from '../../enums/tenders.js';
import { jsonObjectSchema } from '../../primitives/json.js';
import {
  facetBucketSchema,
  facetCountSchema,
  isoDateSchema,
  isoDateTimeSchema,
  serviceCheckSchema,
} from '../common.js';
import { archiveProgressSchema } from '../tenders/stats.js';

const countSchema = z.number().int().nonnegative();

/** Sync health of one source over the recent window. */
export const syncHealthSchema = z.object({
  source: syncedSourceSchema,
  windowHours: z.number().int().positive(),
  runsInWindow: countSchema,
  failuresInWindow: countSchema,
  byStatus: z.array(facetBucketSchema(syncRunStatusSchema)),
  lastRunAt: isoDateTimeSchema.nullable(),
  lastRunStatus: syncRunStatusSchema.nullable(),
  lastSuccessAt: isoDateTimeSchema.nullable(),
});
export type SyncHealth = z.infer<typeof syncHealthSchema>;

/** `GET /v1/console/overview` */
export const consoleOverviewSchema = z.object({
  generatedAt: isoDateTimeSchema,
  notices: z.object({
    total: countSchema,
    open: countSchema,
    closingWithin7Days: countSchema,
    withoutPublishedDate: countSchema,
    earliestPublishedOn: isoDateSchema.nullable(),
    latestPublishedOn: isoDateSchema.nullable(),
    countries: countSchema,
  }),
  freshness: z.object({
    lastSyncedAt: isoDateTimeSchema.nullable(),
    minutesSinceSync: countSchema.nullable(),
    /** Past the configured freshness threshold. */
    stale: z.boolean(),
  }),
  perYear: z.array(z.object({ year: z.number().int().min(1900).max(2200), count: countSchema })),
  topCountries: z.array(facetCountSchema),
  procurementMethods: z.array(facetCountSchema),
  noticeTypes: z.array(facetCountSchema),
  syncHealth: z.array(syncHealthSchema),
  archive: archiveProgressSchema,
  organizations: z.object({
    total: countSchema,
    pending: countSchema,
    confirmed: countSchema,
    rejected: countSchema,
  }),
});
export type ConsoleOverview = z.infer<typeof consoleOverviewSchema>;

/** A non-secret configuration value shown on the system screen. */
export const configEntrySchema = z.object({
  key: z.string().min(1),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
});
export type ConfigEntry = z.infer<typeof configEntrySchema>;

/** `GET /v1/console/system` */
export const consoleSystemSchema = z.object({
  checkedAt: isoDateTimeSchema,
  version: z.string(),
  environment: z.string(),
  checks: z.object({
    database: serviceCheckSchema,
    redis: serviceCheckSchema,
    permify: serviceCheckSchema,
    queues: serviceCheckSchema,
  }),
  /** Live worker processes consuming each queue. */
  workers: z.array(z.object({ queue: z.string().min(1), workers: countSchema })),
  config: z.array(configEntrySchema),
});
export type ConsoleSystem = z.infer<typeof consoleSystemSchema>;

export const queueFailureSchema = z.object({
  jobId: z.string().min(1),
  name: z.string(),
  failedReason: z.string().nullable(),
  attemptsMade: countSchema,
  failedAt: isoDateTimeSchema.nullable(),
});
export type QueueFailure = z.infer<typeof queueFailureSchema>;

export const queueStatsSchema = z.object({
  name: z.string().min(1),
  paused: z.boolean(),
  counts: z.object({
    waiting: countSchema,
    active: countSchema,
    delayed: countSchema,
    failed: countSchema,
    completed: countSchema,
  }),
  /** Most recent failures, newest first. */
  recentFailures: z.array(queueFailureSchema),
});
export type QueueStats = z.infer<typeof queueStatsSchema>;

/** `GET /v1/console/queues` */
export const consoleQueuesSchema = z.object({
  checkedAt: isoDateTimeSchema,
  queues: z.array(queueStatsSchema),
});
export type ConsoleQueues = z.infer<typeof consoleQueuesSchema>;

/** A queued job as an operator follows it; `missing` once BullMQ has trimmed it. */
export const CONSOLE_JOB_STATES = [
  'waiting',
  'delayed',
  'active',
  'completed',
  'failed',
  'missing',
] as const;
export const consoleJobStateSchema = z.enum(CONSOLE_JOB_STATES);
export type ConsoleJobState = z.infer<typeof consoleJobStateSchema>;

/**
 * `GET /v1/console/jobs/:queue/:id` — the state and summary of one job an
 * operator queued (a prune dry run, a re-index). `result` is the handler's own
 * summary; each action's contract names the schema it follows.
 */
export const consoleJobSchema = z.object({
  id: z.string().min(1),
  queue: z.string().min(1),
  name: z.string().nullable(),
  state: consoleJobStateSchema,
  attemptsMade: countSchema,
  result: jsonObjectSchema.nullable(),
  failedReason: z.string().nullable(),
  createdAt: isoDateTimeSchema.nullable(),
  finishedAt: isoDateTimeSchema.nullable(),
});
export type ConsoleJob = z.infer<typeof consoleJobSchema>;
