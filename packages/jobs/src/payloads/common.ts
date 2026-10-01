import type { SyncRunTrigger } from '@pintell/contracts';
import { z } from 'zod';

/**
 * Identifier of a row we own or mirror (notice, document, organization,
 * partition). The database decides the format; the queue only guarantees a
 * bounded, non-blank string so a malformed producer fails at `enqueue`.
 */
export const entityIdSchema = z.string().trim().min(1).max(128);

/** Correlates a job's logs with the HTTP request (or parent job) that queued it. */
export const requestIdSchema = z.string().trim().min(1).max(128);

/**
 * Who started a sync job; recorded on the `sync_runs` audit row, whose other
 * value (`backfill`) the archive slice writes itself.
 */
export const SYNC_TRIGGERS = [
  'schedule',
  'operator',
  'startup',
] as const satisfies readonly SyncRunTrigger[];
export const syncTriggerSchema = z.enum(SYNC_TRIGGERS);
export type SyncTrigger = z.infer<typeof syncTriggerSchema>;

/** Batch size of a sweep job: bounded so one run always fits its time budget. */
export function batchLimit(fallback: number, max: number) {
  return z.number().int().min(1).max(max).default(fallback);
}

/**
 * A walk too long for one job runs as a chain of bounded batches: each job
 * reads past `afterId` and, with `continueUntilDone`, queues the next batch
 * from its last row. A killed worker loses one batch, never the walk.
 */
export const batchChain = {
  afterId: entityIdSchema.optional(),
  continueUntilDone: z.boolean().default(false),
};

/**
 * Every payload is an object that may carry the request id of whoever queued
 * it. Unknown keys are stripped rather than rejected: during a rolling deploy
 * a newer producer may add a field an older worker does not know yet.
 */
export function jobPayload<Shape extends z.ZodRawShape>(shape: Shape) {
  return z.object({ ...shape, requestId: requestIdSchema.optional() });
}
