import { z } from 'zod';

import { mirrorModeSchema } from '../../enums/platform.js';
import { isoDateTimeSchema } from '../common.js';

const countSchema = z.number().int().nonnegative();
/** A change-feed sequence number: decimal text, as the aggregator sends it (a bigint). */
const seqSchema = z.string().regex(/^\d{1,20}$/);

/** How the last `mirror-pull` ended: caught up, stopped by its time budget, or failed. */
export const MIRROR_RUN_STATUSES = ['caught_up', 'partial', 'failed'] as const;
export const mirrorRunStatusSchema = z.enum(MIRROR_RUN_STATUSES);
export type MirrorRunStatus = z.infer<typeof mirrorRunStatusSchema>;

/** The last pull: what it read from the feed and what it did with it. */
export const mirrorRunSchema = z.object({
  at: isoDateTimeSchema,
  status: mirrorRunStatusSchema,
  durationMs: countSchema,
  /** Feed events read (seeding: list items read). */
  events: countSchema,
  /** Rows written (write mode). */
  applied: countSchema,
  /** Events compared with the local rows (shadow mode). */
  compared: countSchema,
  /** Differences found by this run (shadow mode). */
  discrepancies: countSchema,
  /** Why the run failed, as an operator can act on it; never an upstream body. */
  error: z.string().nullable(),
});
export type MirrorRun = z.infer<typeof mirrorRunSchema>;

/** Open differences of one kind: `entity` as the feed names it, `field` what differs. */
export const mirrorDiscrepancyCountSchema = z.object({
  entity: z.string(),
  field: z.string(),
  count: countSchema,
});
export type MirrorDiscrepancyCount = z.infer<typeof mirrorDiscrepancyCountSchema>;

/** One open difference, the most recently seen first. Values are shortened for display. */
export const mirrorDiscrepancySampleSchema = z.object({
  entity: z.string(),
  entityId: z.string(),
  field: z.string(),
  local: z.string().nullable(),
  feed: z.string().nullable(),
  seq: seqSchema.nullable(),
  lastSeenAt: isoDateTimeSchema,
});
export type MirrorDiscrepancySample = z.infer<typeof mirrorDiscrepancySampleSchema>;

/**
 * `GET /v1/console/mirror`: the IFI Aggregator mirror at a glance
 * (docs/MIRROR.md). `lagSeconds` is an upper bound: everything up to the feed's
 * watermark at `caughtUpAt` is applied, so no unapplied change is older than that.
 */
export const mirrorStatusSchema = z.object({
  /** The mode the API is configured with (the worker reads the same variable). */
  mode: mirrorModeSchema,
  /** The mode that produced the stored cursor; null before the first pull. */
  cursorMode: mirrorModeSchema.nullable(),
  appliedSeq: seqSchema.nullable(),
  /** The newest sequence number a webhook announced. */
  announcedSeq: seqSchema.nullable(),
  caughtUpAt: isoDateTimeSchema.nullable(),
  lagSeconds: countSchema.nullable(),
  /** A re-seed from the list endpoints in progress (write mode). */
  seeding: z
    .object({
      phase: z.string(),
      startedAt: isoDateTimeSchema,
      since: isoDateTimeSchema.nullable(),
    })
    .nullable(),
  lastRun: mirrorRunSchema.nullable(),
  discrepancies: z.object({
    total: countSchema,
    byField: z.array(mirrorDiscrepancyCountSchema),
    samples: z.array(mirrorDiscrepancySampleSchema),
  }),
});
export type MirrorStatus = z.infer<typeof mirrorStatusSchema>;
