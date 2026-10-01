import { z } from 'zod';

import { extractionLayerSchema, extractionRunStatusSchema } from '../../enums/compliance.js';
import { chunkSourceTypeSchema, indexStatusSchema } from '../../enums/platform.js';
import {
  categorySourceSchema,
  consultingAudienceSchema,
  consultingSubcategorySchema,
  tenderCategorySchema,
} from '../../enums/tenders.js';
import {
  countrySchema,
  facetBucketSchema,
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  isOrderedRange,
  noticeIdSchema,
  queryListSchema,
} from '../common.js';
import { extractionQualitySchema, extractionSpendingSchema } from './extraction-health.js';

const countSchema = z.number().int().nonnegative();

/**
 * One extraction run. `requirements` and `expertPositions` are reported side
 * by side, never summed: a consulting REOI that names its team and states no
 * financial threshold is a successful run with zero requirements.
 */
export const extractionRunRowSchema = z.object({
  id: idSchema,
  noticeId: noticeIdSchema,
  title: z.string(),
  countries: z.array(countrySchema),
  layers: z.array(extractionLayerSchema),
  status: extractionRunStatusSchema,
  model: z.string().nullable(),
  requirements: countSchema,
  expertPositions: countSchema,
  costUsd: z.number().nonnegative(),
  durationMs: countSchema.nullable(),
  error: z.string().nullable(),
  createdAt: isoDateTimeSchema,
});
export type ExtractionRunRow = z.infer<typeof extractionRunRowSchema>;

/**
 * `GET /v1/console/compliance` — safe to poll: reads counts, never queues work.
 * Counts are over open focus notices only, measured against the configured
 * depth; `stalled` is attempted, never succeeded and past the retry cap.
 */
export const complianceStatusSchema = z.object({
  checkedAt: isoDateTimeSchema,
  autoExtract: z.boolean(),
  batchSize: countSchema,
  /** A missing model key is a working state: the free layer still runs. */
  modelAvailable: z.boolean(),
  layers: z.array(
    z.object({ layer: extractionLayerSchema, enabled: z.boolean(), model: z.string().nullable() }),
  ),
  active: z.object({
    notices: countSchema,
    read: countSchema,
    pending: countSchema,
    stalled: countSchema,
    withRequirements: countSchema,
    withExperts: countSchema,
  }),
  runs: z.object({
    total: countSchema,
    failed: countSchema,
    /** A layer failed and the others still produced rows. */
    degraded: countSchema.default(0),
    lastRunAt: isoDateTimeSchema.nullable(),
    costUsd: z.number().nonnegative(),
  }),
  reviewQueue: z.object({ pending: countSchema }),
  recentRuns: z.array(extractionRunRowSchema),
  quality: extractionQualitySchema.optional(),
  spending: extractionSpendingSchema.optional(),
});
export type ComplianceStatus = z.infer<typeof complianceStatusSchema>;

/** `GET /v1/console/index` — the retrieval index as PostgreSQL reports it. */
export const indexStatusReportSchema = z.object({
  checkedAt: isoDateTimeSchema,
  /** Whether embeddings can run here at all (switch on, key present). */
  enabled: z.boolean(),
  embedModel: z.string(),
  dimensions: z.number().int().positive(),
  pipelineVersion: z.number().int().nonnegative(),
  chunks: z.object({
    total: countSchema,
    embedded: countSchema,
    /** Written by an older pipeline version; re-indexed in the background. */
    stale: countSchema,
  }),
  sourcesByStatus: z.array(facetBucketSchema(indexStatusSchema)),
  chunksBySourceType: z.array(facetBucketSchema(chunkSourceTypeSchema)),
  archive: z.object({
    noticesTotal: countSchema,
    noticesIndexed: countSchema,
    documentsTotal: countSchema,
    documentsIndexed: countSchema,
  }),
  /** Most recent failures, newest first. */
  failed: z.array(
    z.object({
      sourceType: chunkSourceTypeSchema,
      sourceId: z.string().min(1),
      error: z.string().nullable(),
      updatedAt: isoDateTimeSchema,
    }),
  ),
  lastIndexedAt: isoDateTimeSchema.nullable(),
});
export type IndexStatusReport = z.infer<typeof indexStatusReportSchema>;

/**
 * Similar-award neighbour coverage (L-39): notices the finder can serve
 * (indexed, with a direction it matches on) and those holding a list from the
 * current method, in the whole mirror and in the focus group.
 */
export const neighbourCoverageSchema = z.object({
  algoVersion: z.number().int().positive(),
  eligible: countSchema,
  current: countSchema,
  focusEligible: countSchema,
  focusCurrent: countSchema,
  lastComputedAt: isoDateTimeSchema.nullable(),
});
export type NeighbourCoverage = z.infer<typeof neighbourCoverageSchema>;

/** `GET /v1/console/index` as the console reads it: the index report plus neighbour coverage. */
export const consoleIndexStatusSchema = indexStatusReportSchema.extend({
  neighbours: neighbourCoverageSchema,
});
export type ConsoleIndexStatus = z.infer<typeof consoleIndexStatusSchema>;

/** Which sources a re-index walks (legacy `archive_to_qdrant --kind`). */
export const REINDEX_KINDS = ['all', 'notices', 'documents'] as const;
export const reindexKindSchema = z.enum(REINDEX_KINDS);
export type ReindexKind = z.infer<typeof reindexKindSchema>;

/**
 * `POST /v1/console/actions/reindex`: queue indexing for sources whose index
 * entry is missing or stale. A dry run counts them without queueing anything,
 * which is how the embedding bill is known before it is agreed to.
 */
export const reindexActionBodySchema = z.object({
  kind: reindexKindSchema.default('all'),
  /** Only notices of the focus country group (and documents they link). */
  focus: z.boolean().default(false),
  /** Sources per batch. */
  limit: z.number().int().min(1).max(5000).optional(),
  dryRun: z.boolean().default(false),
  /** Queue the next batch after each one until nothing is stale. */
  continueUntilDone: z.boolean().default(false),
});
export type ReindexActionBody = z.infer<typeof reindexActionBodySchema>;

/** What a re-index job reports. `pending*` count the whole selection, not only this batch. */
export const reindexReportSchema = z.object({
  dryRun: z.boolean(),
  kind: reindexKindSchema,
  focus: z.boolean(),
  /** Queued by this batch, or that a real run would queue. */
  notices: countSchema,
  documents: countSchema,
  pendingNotices: countSchema,
  pendingDocuments: countSchema,
  /** The next batch was queued. */
  continued: z.boolean(),
  /** Why nothing was queued: indexing is switched off or has no embedding key. */
  stoppedEarly: z.enum(['disabled', 'not_configured']).nullable(),
});
export type ReindexReport = z.infer<typeof reindexReportSchema>;

/** `POST /v1/console/actions/neighbours` (legacy `compute_similar_awards`). */
export const neighboursActionBodySchema = z.object({
  /** The whole mirror rather than the focus group (legacy `--everywhere`). */
  everywhere: z.boolean().default(false),
  /** Rewrite notices that already hold a current list (legacy `--recompute`). */
  recompute: z.boolean().default(false),
  limit: z.number().int().min(1).max(5000).optional(),
  continueUntilDone: z.boolean().default(false),
});
export type NeighboursActionBody = z.infer<typeof neighboursActionBodySchema>;

export const neighboursReportSchema = z.object({
  everywhere: z.boolean(),
  recompute: z.boolean(),
  queued: countSchema,
  continued: z.boolean(),
});
export type NeighboursReport = z.infer<typeof neighboursReportSchema>;

/** `GET /v1/console/categories/export` — rows for an offline review round-trip. */
export const categoryExportQuerySchema = z
  .object({
    category: queryListSchema(tenderCategorySchema).optional(),
    source: queryListSchema(categorySourceSchema).optional(),
    /** Only rows the classifier was less sure about than this. */
    maxConfidence: z.coerce.number().min(0).max(1).optional(),
    publishedFrom: isoDateSchema.optional(),
    publishedTo: isoDateSchema.optional(),
    limit: z.coerce.number().int().min(1).max(5000).default(1000),
  })
  .refine((query) => isOrderedRange(query.publishedFrom, query.publishedTo), {
    message: 'publishedTo is before publishedFrom',
    path: ['publishedTo'],
  });
export type CategoryExportQuery = z.infer<typeof categoryExportQuerySchema>;

export const categoryExportRowSchema = z.object({
  noticeId: noticeIdSchema,
  title: z.string(),
  countries: z.array(countrySchema),
  noticeType: z.string(),
  procurementGroup: z.string().nullable(),
  procurementMethodName: z.string().nullable(),
  category: tenderCategorySchema,
  subcategory: consultingSubcategorySchema.nullable(),
  audience: consultingAudienceSchema.nullable(),
  categorySource: categorySourceSchema.nullable(),
  confidence: z.number().min(0).max(1).nullable(),
  rationale: z.string().nullable(),
});
export type CategoryExportRow = z.infer<typeof categoryExportRowSchema>;

export const categoryExportResponseSchema = z.object({
  items: z.array(categoryExportRowSchema),
  /** Rows matching the filters; above `items.length` when `limit` cut the export. */
  total: countSchema,
});
export type CategoryExportResponse = z.infer<typeof categoryExportResponseSchema>;

/** One reviewed row. A subcategory is only valid on a consulting notice. */
export const categoryImportRowSchema = z
  .object({
    noticeId: noticeIdSchema,
    category: tenderCategorySchema,
    subcategory: consultingSubcategorySchema.nullable().default(null),
  })
  .refine((row) => row.subcategory === null || row.category === 'consulting', {
    message: 'Only consulting notices take a subcategory',
    path: ['subcategory'],
  });
export type CategoryImportRow = z.infer<typeof categoryImportRowSchema>;

/** `POST /v1/console/categories/import` — imported rows become `manual` and are protected. */
export const categoryImportBodySchema = z.object({
  rows: z.array(categoryImportRowSchema).min(1).max(5000),
});
export type CategoryImportBody = z.infer<typeof categoryImportBodySchema>;

export const CATEGORY_IMPORT_ERRORS = ['not_found', 'duplicate'] as const;
export const categoryImportErrorSchema = z.enum(CATEGORY_IMPORT_ERRORS);
export type CategoryImportError = z.infer<typeof categoryImportErrorSchema>;

export const categoryImportResultSchema = z.object({
  received: countSchema,
  updated: countSchema,
  unchanged: countSchema,
  notFound: countSchema,
  duplicates: countSchema,
  /** The first rows that were not applied (`row` is the 0-based index in `rows`). */
  errors: z
    .array(
      z.object({
        row: countSchema,
        noticeId: noticeIdSchema,
        code: categoryImportErrorSchema,
      }),
    )
    .max(100),
});
export type CategoryImportResult = z.infer<typeof categoryImportResultSchema>;
