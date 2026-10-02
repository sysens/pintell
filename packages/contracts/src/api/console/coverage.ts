import { z } from 'zod';

import { documentKindSchema, documentStatusSchema } from '../../enums/documents.js';
import { categorySourceSchema, tenderCategorySchema } from '../../enums/tenders.js';
import { facetBucketSchema, httpUrlSchema, isoDateTimeSchema } from '../common.js';

const countSchema = z.number().int().nonnegative();

/** A mirrored document whose last attempt did not produce readable text. */
export const harvestFailureSchema = z.object({
  documentId: z.uuid(),
  url: httpUrlSchema.nullable(),
  kind: documentKindSchema,
  status: documentStatusSchema,
  httpStatus: z.number().int().nullable(),
  attempts: countSchema,
  lastError: z.string().nullable(),
  /** An archive that was fetched but could not be opened: `no_text`, yet no scan. */
  unopenedArchive: z.boolean(),
  lastAttemptAt: isoDateTimeSchema.nullable(),
  nextAttemptAt: isoDateTimeSchema.nullable(),
});
export type HarvestFailure = z.infer<typeof harvestFailureSchema>;

/**
 * `GET /v1/console/harvest` — what the harvest has reached over the whole
 * mirrored corpus (legacy `harvest_documents --status`). Uploads are not part
 * of it. `reachableRate` is the share of tried links that produced a readable
 * document; null before anything was tried.
 */
export const harvestReportSchema = z.object({
  checkedAt: isoDateTimeSchema,
  /** The worker's HARVEST_ENABLED: whether discovery and fetching run on their schedule. */
  scheduled: z.boolean(),
  total: countSchema,
  pending: countSchema,
  attempted: countSchema,
  fetched: countSchema,
  accessDenied: countSchema,
  unreachable: countSchema,
  noText: countSchema,
  rejected: countSchema,
  /** Stored without a text layer: scans only OCR could read. */
  scanned: countSchema,
  /** Retryable and due now: what the next sweep would queue. */
  dueNow: countSchema,
  reachableRate: z.number().min(0).max(1).nullable(),
  averageChars: z.number().nonnegative().nullable(),
  byKind: z.array(facetBucketSchema(documentKindSchema)),
  /** The latest failed attempts, newest first. */
  recentFailures: z.array(harvestFailureSchema),
});
export type HarvestReport = z.infer<typeof harvestReportSchema>;

/** Classification coverage of one set of notices. */
export const classificationCoverageSchema = z.object({
  notices: countSchema,
  classified: countSchema,
  /** Never read by the rules or the model. */
  unread: countSchema,
  /** Read by the rules at a confidence the model would be asked about. */
  lowConfidence: countSchema,
  byCategory: z.array(facetBucketSchema(tenderCategorySchema)),
  bySource: z.array(facetBucketSchema(categorySourceSchema)),
});
export type ClassificationCoverage = z.infer<typeof classificationCoverageSchema>;

/**
 * `GET /v1/console/classification` (legacy `enrich_tenders --status`). The
 * focus feed (open opportunities of the focus group) and the whole mirror are
 * reported apart: reading only the feed is what let the legacy archive sit
 * unclassified unnoticed.
 */
export const classificationReportSchema = z.object({
  checkedAt: isoDateTimeSchema,
  /** A model key is configured; whether it is spent is the worker's AI_CLASSIFY_ENABLED. */
  modelAvailable: z.boolean(),
  /** The worker's AI_CLASSIFY_ENABLED: whether unsure rule labels are sent to the model at all. */
  aiEnabled: z.boolean(),
  ruleThreshold: z.number().min(0).max(1),
  focus: classificationCoverageSchema,
  archive: classificationCoverageSchema,
});
export type ClassificationReport = z.infer<typeof classificationReportSchema>;
