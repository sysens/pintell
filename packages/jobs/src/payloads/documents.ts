import {
  evidenceRequirementSchema,
  EXTRACTION_LAYERS,
  extractionLayerSchema,
  harvestModeSchema,
  localeSchema,
  reindexKindSchema,
} from '@pintell/contracts';
import { z } from 'zod';

import { batchChain, batchLimit, entityIdSchema, jobPayload } from './common.js';

// -- harvest ------------------------------------------------------------------

/**
 * Discover document links in notice bodies and project feeds (L-17), then
 * queue `fetch-document` for every document whose retry backoff has elapsed.
 * `mode` runs one half alone (legacy `harvest_documents --discover` / `--fetch`).
 */
export const discoverLinksPayload = jobPayload({
  limit: batchLimit(500, 5000),
  mode: harvestModeSchema.default('all'),
  /** Fetches queued; bounded so one sweep stays gentle per host. */
  fetchLimit: batchLimit(100, 1000),
});

/** Fetch one mirrored document through the SSRF-safe fetcher (L-18). */
export const fetchDocumentPayload = jobPayload({
  documentId: entityIdSchema,
});

/**
 * An upload has landed in object storage: verify it, extract its text and
 * hand it on (L-21, decision R5). With `organizationId` it is that
 * organization's private file, read for it alone; without, an operator's
 * file for a notice they entered, public like any mirrored document.
 *
 * It belongs either to a notice (`noticeId`) or to an expert search the
 * organization opened with a tender document of its own (`expertSearchId`).
 */
export const processUploadPayload = jobPayload({
  documentId: entityIdSchema,
  organizationId: entityIdSchema.optional(),
  noticeId: entityIdSchema.optional(),
  expertSearchId: entityIdSchema.optional(),
})
  .refine(
    (payload) => (payload.noticeId === undefined) !== (payload.expertSearchId === undefined),
    { error: 'An upload belongs to a notice or to an expert search, exactly one.' },
  )
  .refine(
    (payload) => payload.expertSearchId === undefined || payload.organizationId !== undefined,
    { error: 'An expert search belongs to an organization: its upload names the organization.' },
  );

// -- extract ------------------------------------------------------------------

/**
 * Why an extraction run was queued; stored on the run for the compliance console.
 * `requested`: an organization asked for the tender's analysis on its compliance page.
 */
export const EXTRACTION_REASONS = [
  'new_notice',
  'new_document',
  'schedule',
  'operator',
  'requested',
] as const;
export const extractionReasonSchema = z.enum(EXTRACTION_REASONS);
export type ExtractionReason = z.infer<typeof extractionReasonSchema>;

/**
 * Layers normalised to pipeline order without duplicates, so `['L3', 'L1', 'L1']`
 * and `['L1', 'L3']` are the same request (and the same deduplication id).
 */
export const extractionLayersSchema = z
  .array(extractionLayerSchema)
  .min(1)
  .max(EXTRACTION_LAYERS.length * 2)
  .transform((layers) => EXTRACTION_LAYERS.filter((layer) => layers.includes(layer)));

/** Read one notice's requirements, L1 → L2 → L3 (L-22..L-31). */
export const extractNoticePayload = jobPayload({
  noticeId: entityIdSchema,
  layers: extractionLayersSchema,
  /** Re-read even when a current run exists (operator action, new document). */
  force: z.boolean().default(false),
  reason: extractionReasonSchema,
});

/**
 * Sweep: extract every open focus notice not read yet (L-30). Without
 * `layers` the worker uses the deepest set it can pay for, as legacy did.
 */
export const extractPendingPayload = jobPayload({
  limit: batchLimit(25, 200),
  layers: extractionLayersSchema.optional(),
  force: z.boolean().default(false),
});

/** L3 over one organization's private upload; results stay private to it (R6). */
export const extractUploadPayload = jobPayload({
  documentId: entityIdSchema,
  organizationId: entityIdSchema,
  noticeId: entityIdSchema,
});

/**
 * Reads the tender document of an expert search for the positions it asks
 * for; the search and its positions stay private to the organization.
 */
export const readExpertSearchPayload = jobPayload({
  searchId: entityIdSchema,
  documentId: entityIdSchema,
  organizationId: entityIdSchema,
});

/** The most candidates one evidence check reads: the ones a position shows, with room to spare. */
export const MAX_EVIDENCE_CANDIDATES = 20;

/**
 * Checks the candidates shown under one position of an expert search: a
 * model reads each profile for what it shows of the position's requirements.
 * The requirements travel with the job, worded as the API showed them, so the
 * check answers exactly what the member saw (`requirementsKey` names that
 * wording). Asked for by the organization: it spends AI, from its token budget.
 */
export const checkExpertEvidencePayload = jobPayload({
  searchId: entityIdSchema,
  organizationId: entityIdSchema,
  positionId: z.string().trim().min(1).max(32),
  title: z.string().trim().min(1).max(300),
  requirements: z
    .array(z.object({ id: evidenceRequirementSchema, text: z.string().trim().min(1).max(4000) }))
    .min(1)
    .max(10),
  requirementsKey: z.string().trim().min(1).max(64),
  expertIds: z.array(entityIdSchema).min(1).max(MAX_EVIDENCE_CANDIDATES),
  /** The language the reasons are written in: the asking member's. */
  locale: localeSchema,
});

/**
 * Looks one directory expert up at the people-data gateway: the position held
 * now, the project of that work and when it ends, a work and a personal
 * email. Asked for by a member on the expert's page; `organizationId` is whose
 * daily allowance it counts against and whose token budget pays the reading.
 */
export const lookupExpertPayload = jobPayload({
  expertId: entityIdSchema,
  organizationId: entityIdSchema,
  userId: entityIdSchema,
  /** The language the project summary is written in: the asking member's. */
  locale: localeSchema,
});

/**
 * Transcribes a scan, a PDF without a text layer, page by page with the model,
 * then hands it on as a readable file of its kind is handed on.
 *
 * - An organization's upload (`organizationId`, with its notice or its expert
 *   search, exactly one): paid from that organization's token budget, then
 *   read for it as `process-upload` would have queued it.
 * - A public document (neither): queued by the extraction sweep for the open
 *   notices of the reading scope linking it, paid from the public spend
 *   ceilings, then indexed and read for those notices like any fetched
 *   document.
 */
export const transcribeDocumentPayload = jobPayload({
  documentId: entityIdSchema,
  organizationId: entityIdSchema.optional(),
  noticeId: entityIdSchema.optional(),
  expertSearchId: entityIdSchema.optional(),
}).refine(
  (payload) =>
    payload.organizationId === undefined
      ? payload.noticeId === undefined && payload.expertSearchId === undefined
      : (payload.noticeId === undefined) !== (payload.expertSearchId === undefined),
  {
    error:
      "An organization's scan belongs to a notice or to an expert search, exactly one; a public scan to neither.",
  },
);

/** Scope-of-work summary for one notice (technical task Module 1). */
export const summariseNoticePayload = jobPayload({
  noticeId: entityIdSchema,
});

/**
 * Judge which of one organization's projects are the similar work a notice's
 * open criteria ask for (M3 §4.3). Asked for by the organization: it spends AI.
 */
export const judgeSimilarityPayload = jobPayload({
  organizationId: entityIdSchema,
  noticeId: entityIdSchema,
});

// -- index --------------------------------------------------------------------

export const indexNoticePayload = jobPayload({
  noticeId: entityIdSchema,
});

export const indexDocumentPayload = jobPayload({
  documentId: entityIdSchema,
});

/** Precompute a notice's similar-award neighbours (L-39). */
export const computeNeighboursPayload = jobPayload({
  noticeId: entityIdSchema,
});

/** Sweep: embed what appeared since the last run, then refresh neighbours. */
export const indexPendingPayload = jobPayload({
  limit: batchLimit(200, 2000),
});

/**
 * Operator re-index of a scope (legacy `archive_to_qdrant --kind/--focus/
 * --limit/--dry-run`): queue `index-notice`/`index-document` for every source
 * whose entry is missing or stale. A dry run only counts.
 */
export const reindexScopePayload = jobPayload({
  kind: reindexKindSchema.default('all'),
  focus: z.boolean().default(false),
  limit: batchLimit(500, 5000),
  dryRun: z.boolean().default(false),
  ...batchChain,
});

/**
 * Bulk similar-award neighbours (legacy `compute_similar_awards --all/
 * --recompute/--everywhere`): queue `compute-neighbours` for indexed notices
 * without a current list, or for every eligible one with `recompute`.
 */
export const recomputeNeighboursPayload = jobPayload({
  everywhere: z.boolean().default(false),
  recompute: z.boolean().default(false),
  limit: batchLimit(200, 5000),
  ...batchChain,
});

/**
 * Walk the HNSW graphs once so their pages stay resident: the legacy
 * deployment measured 2.1 s for the first vector query after an idle spell
 * and 32 ms for every one after it (D63). Costs no embedding call.
 */
export const warmVectorIndexesPayload = jobPayload({});
