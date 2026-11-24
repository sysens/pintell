import { z } from 'zod';

import { extractionLayerSchema } from '../../enums/compliance.js';
import {
  partitionKindSchema,
  partitionStatusSchema,
  syncRunStatusSchema,
} from '../../enums/platform.js';
import { enrichStepSchema } from '../../enums/product.js';
import {
  ingestedSourceSchema,
  noticeSourceSchema,
  syncedSourceSchema,
} from '../../enums/tenders.js';
import { pageQuerySchema, pageSchema } from '../../primitives/pagination.js';
import {
  countrySchema,
  idSchema,
  isoDateTimeSchema,
  noticeIdSchema,
  queryListSchema,
  searchTextSchema,
} from '../common.js';

const countSchema = z.number().int().nonnegative();

/**
 * Who started a sync run: the schedule, an operator, the worker's first boot
 * on an empty database (legacy `INITIAL_SYNC_ENABLED`), or an archive slice.
 */
export const SYNC_RUN_TRIGGERS = ['schedule', 'operator', 'startup', 'backfill'] as const;
export const syncRunTriggerSchema = z.enum(SYNC_RUN_TRIGGERS);
export type SyncRunTrigger = z.infer<typeof syncRunTriggerSchema>;

/** An upstream procurement method code (`QCBS`), stored upper-case as the World Bank sends it. */
export const methodCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{1,20}$/, 'Expected a procurement method code')
  .transform((code) => code.toUpperCase());

/** One sync run: what was asked of upstream and what it changed. */
export const syncRunSchema = z.object({
  id: idSchema,
  source: noticeSourceSchema,
  /** `schedule`, `manual:<user>`, `backfill`… — free text for the audit trail. */
  trigger: z.string(),
  status: syncRunStatusSchema,
  startedAt: isoDateTimeSchema,
  finishedAt: isoDateTimeSchema.nullable(),
  durationSeconds: z.number().nonnegative().nullable(),
  pagesRequested: countSchema,
  pagesFetched: countSchema,
  pagesFailed: countSchema,
  noticesSeen: countSchema,
  created: countSchema,
  updated: countSchema,
  unchanged: countSchema,
  skipped: countSchema,
  upstreamTotal: countSchema.nullable(),
  errorMessage: z.string().nullable(),
  /** What the run went through that was not an error, e.g. a portal session signed in again. */
  notes: z.array(z.string()).default([]),
});
export type SyncRun = z.infer<typeof syncRunSchema>;

/** `GET /v1/console/sync-runs` — newest first. */
export const syncRunListQuerySchema = pageQuerySchema.extend({
  source: syncedSourceSchema.optional(),
  status: queryListSchema(syncRunStatusSchema).optional(),
  trigger: queryListSchema(syncRunTriggerSchema).optional(),
  /** Matched anywhere in the run's error text. */
  q: searchTextSchema.optional(),
});
export type SyncRunListQuery = z.infer<typeof syncRunListQuerySchema>;

export const syncRunListResponseSchema = pageSchema(syncRunSchema);
export type SyncRunListResponse = z.infer<typeof syncRunListResponseSchema>;

/**
 * A partition's stable key, which is also its id: `recent`, `country:Kyrgyz
 * Republic`, `country:India|method:QCBS`. Colons, bars and spaces are part of
 * it, so it is not an `idSchema`; routes carry it percent-encoded.
 */
export const partitionKeySchema = z.string().min(1).max(200);

/** One slice of the World Bank archive walk (the API caps offsets at 100k). */
export const partitionSchema = z.object({
  id: partitionKeySchema,
  key: partitionKeySchema,
  kind: partitionKindSchema,
  label: z.string(),
  filters: z.record(z.string(), z.string()),
  status: partitionStatusSchema,
  nextOffset: countSchema,
  upstreamTotal: countSchema.nullable(),
  /** What the offset cap lets us reach; below `upstreamTotal` the partition is subdivided. */
  reachableTotal: countSchema.nullable(),
  progressPercent: z.number().min(0).max(100),
  pagesDone: countSchema,
  pagesFailed: countSchema,
  created: countSchema,
  updated: countSchema,
  unchanged: countSchema,
  lastError: z.string().nullable(),
  startedAt: isoDateTimeSchema.nullable(),
  finishedAt: isoDateTimeSchema.nullable(),
  updatedAt: isoDateTimeSchema,
});
export type Partition = z.infer<typeof partitionSchema>;

/** `GET /v1/console/partitions` */
export const partitionListQuerySchema = pageQuerySchema.extend({
  status: queryListSchema(partitionStatusSchema).optional(),
  kind: partitionKindSchema.optional(),
  q: searchTextSchema.optional(),
});
export type PartitionListQuery = z.infer<typeof partitionListQuerySchema>;

export const partitionListResponseSchema = pageSchema(partitionSchema);
export type PartitionListResponse = z.infer<typeof partitionListResponseSchema>;

/** `POST /v1/console/partitions/rescan` — re-plans partitions from upstream totals. */
export const partitionRescanResponseSchema = z.object({
  created: countSchema,
  total: countSchema,
});
export type PartitionRescanResponse = z.infer<typeof partitionRescanResponseSchema>;

/** `POST /v1/console/partitions/:id/run` (`reset` takes no body and returns the partition). */
export const partitionRunBodySchema = z.object({
  pages: z.number().int().min(1).max(100).optional(),
});
export type PartitionRunBody = z.infer<typeof partitionRunBodySchema>;

/**
 * `POST /v1/console/actions/sync` (legacy `TriggerSyncSerializer`). Country,
 * method code and rows per page narrow a World Bank run; `refreshProfiles`
 * re-reads every open ADB/EBRD profile page (legacy `--refresh-profiles`);
 * AIIB is one static register and has neither option. Only a bank Pintell
 * ingests itself can be synced from here; the mirror-only ones follow the feed.
 */
export const syncActionBodySchema = z.object({
  source: ingestedSourceSchema,
  /** Cap on listing pages walked; the source's default otherwise. */
  pages: z.number().int().min(1).max(500).optional(),
  /** Upstream `project_ctry_name`, exactly as the World Bank spells it. */
  country: countrySchema.optional(),
  methodCode: methodCodeSchema.optional(),
  /** Rows per upstream page (World Bank). */
  rows: z.number().int().min(1).max(500).optional(),
  refreshProfiles: z.boolean().default(false),
});
export type SyncActionBody = z.infer<typeof syncActionBodySchema>;

/** `POST /v1/console/actions/backfill` — World Bank archive only. */
export const backfillActionBodySchema = z.object({
  /** Run this partition only; the next pending ones otherwise. */
  partitionKey: z.string().min(1).max(200).optional(),
  pages: z.number().int().min(1).max(500).optional(),
  /** Rows per upstream page; offsets are counted in rows, so any size resumes cleanly. */
  rows: z.number().int().min(1).max(500).optional(),
});
export type BackfillActionBody = z.infer<typeof backfillActionBodySchema>;

/** `POST /v1/console/actions/enrich` */
export const enrichActionBodySchema = z.object({
  steps: z
    .array(enrichStepSchema)
    .min(1)
    .refine((steps) => new Set(steps).size === steps.length, 'Steps must be unique'),
  /** Rows per step. */
  limit: z.number().int().min(1).max(5000).optional(),
});
export type EnrichActionBody = z.infer<typeof enrichActionBodySchema>;

/** `POST /v1/console/actions/extract` — one notice, or the next batch of open ones. */
export const extractActionBodySchema = z.object({
  noticeId: noticeIdSchema.optional(),
  /** Layers to run; the deployment's configured depth otherwise. */
  layers: z.array(extractionLayerSchema).min(1).max(3).optional(),
  limit: z.number().int().min(1).max(500).optional(),
  /** Re-read notices already read at this depth. */
  force: z.boolean().default(false),
});
export type ExtractActionBody = z.infer<typeof extractActionBodySchema>;

/**
 * `POST /v1/console/actions/prune` (L-07). A dry run unless `apply`; applying
 * names the completed dry run the operator was shown, so nothing is deleted
 * that was not listed first.
 */
export const pruneActionBodySchema = z
  .object({
    apply: z.boolean().default(false),
    /** Leave the bytes of removed documents in object storage (legacy `--keep-blobs`). */
    keepBlobs: z.boolean().default(false),
    dryRunJobId: z.string().trim().min(1).max(64).optional(),
  })
  .refine((body) => !body.apply || body.dryRunJobId !== undefined, {
    message: 'Applying needs the dry run it follows',
    path: ['dryRunJobId'],
  });
export type PruneActionBody = z.infer<typeof pruneActionBodySchema>;

export const PRUNE_REFUSALS = ['focus_ingestion_off', 'unknown_group'] as const;
export const pruneRefusalSchema = z.enum(PRUNE_REFUSALS);

/** What a prune job reports (its BullMQ result), dry run or applied. */
export const pruneReportSchema = z.object({
  dryRun: z.boolean(),
  group: z.string(),
  scanned: countSchema,
  outOfScope: countSchema,
  /** Countries of the notices that go, sorted; the first 50. */
  countries: z.array(z.string()),
  keepBlobs: z.boolean(),
  removed: z
    .object({
      notices: countSchema,
      documents: countSchema,
      blobs: countSchema,
      blobFailures: countSchema,
      projects: countSchema,
      partitions: countSchema,
    })
    .optional(),
});
export type PruneReport = z.infer<typeof pruneReportSchema>;

export const pruneResultSchema = z.union([
  pruneReportSchema,
  z.object({ refused: z.literal(true), reason: pruneRefusalSchema }),
]);
export type PruneResult = z.infer<typeof pruneResultSchema>;

/**
 * `POST /v1/console/actions/harvest` (legacy `harvest_documents`): register
 * the links notices point at, fetch the documents that are due, or both.
 */
export const HARVEST_MODES = ['all', 'discover', 'fetch'] as const;
export const harvestModeSchema = z.enum(HARVEST_MODES);
export type HarvestMode = z.infer<typeof harvestModeSchema>;

export const harvestActionBodySchema = z.object({
  mode: harvestModeSchema.default('all'),
  /** Notice bodies read for links. */
  discoverLimit: z.number().int().min(1).max(5000).optional(),
  /** Documents queued for a fetch. */
  fetchLimit: z.number().int().min(1).max(1000).optional(),
});
export type HarvestActionBody = z.infer<typeof harvestActionBodySchema>;

/**
 * Which notices a classification run reads (legacy `enrich_tenders`):
 * - `pending`: open notices the rules never read; the model only for focus-country ones;
 * - `archive`: unread notices of the whole mirror (`--classify-archive`);
 * - `reclassify`: every row the rules own, again, after a keyword change (`--reclassify`);
 * - `selected`: exactly `noticeIds`.
 * Manual, AI and agent labels are never overwritten by the rules.
 */
export const CLASSIFY_SCOPES = ['pending', 'archive', 'reclassify', 'selected'] as const;
export const classifyScopeSchema = z.enum(CLASSIFY_SCOPES);
export type ClassifyScope = z.infer<typeof classifyScopeSchema>;

/** `POST /v1/console/actions/classify` */
export const classifyActionBodySchema = z
  .object({
    scope: classifyScopeSchema,
    /** Notices per batch. */
    limit: z.number().int().min(1).max(500).optional(),
    /** Queue the next batch after each one until the scope is exhausted. */
    continueUntilDone: z.boolean().default(false),
    /** Never call the model (legacy `--no-ai`). */
    rulesOnly: z.boolean().default(false),
    noticeIds: z
      .array(noticeIdSchema)
      .min(1)
      .max(500)
      .refine((ids) => new Set(ids).size === ids.length, 'Notice ids must be unique')
      .optional(),
  })
  .refine((body) => (body.scope === 'selected') === (body.noticeIds !== undefined), {
    message: 'Notice ids go with the `selected` scope only',
    path: ['noticeIds'],
  });
export type ClassifyActionBody = z.infer<typeof classifyActionBodySchema>;
