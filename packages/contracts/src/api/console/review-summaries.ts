import { z } from 'zod';

import { groundingSchema, reviewStatusSchema } from '../../enums/compliance.js';
import { pageQuerySchema, pageSchema } from '../../primitives/pagination.js';
import {
  countrySchema,
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  noticeIdSchema,
  queryListSchema,
  searchTextSchema,
} from '../common.js';
import { operatorRefSchema } from './organizations.js';
import { reviewDecisionSchema } from './review.js';

const countSchema = z.number().int().nonnegative();

/**
 * A notice's scope-of-work reading as operators review it (L-31): the summary
 * in three languages and the confidence of the pass that wrote it. Below the
 * review threshold the reading — summary, evaluation criteria and required
 * documents together — waits here until an operator approves, corrects or
 * rejects it. Uzbek and Russian are null when the pass wrote none.
 */
export const consoleSummarySchema = z.object({
  noticeId: noticeIdSchema,
  noticeTitle: z.string(),
  noticeCountry: countrySchema.nullable(),
  noticeDeadlineDate: isoDateSchema.nullable(),
  scopeSummary: z.object({
    en: z.string(),
    uz: z.string().nullable(),
    ru: z.string().nullable(),
  }),
  extractionConfidence: z.number().min(0).max(1).nullable(),
  reviewStatus: reviewStatusSchema,
  reviewedAt: isoDateTimeSchema.nullable(),
  reviewedBy: operatorRefSchema.nullable(),
  reviewNote: z.string().nullable(),
  runId: idSchema.nullable(),
  evaluationCriteria: countSchema,
  requiredDocuments: countSchema,
  updatedAt: isoDateTimeSchema,
});
export type ConsoleSummary = z.infer<typeof consoleSummarySchema>;

/** `GET /v1/console/summaries` — `reviewStatus=pending` alone is the queue, oldest first. */
export const consoleSummaryListQuerySchema = pageQuerySchema.extend({
  reviewStatus: queryListSchema(reviewStatusSchema).optional(),
  q: searchTextSchema.optional(),
});
export type ConsoleSummaryListQuery = z.infer<typeof consoleSummaryListQuerySchema>;

export const consoleSummaryListResponseSchema = pageSchema(consoleSummarySchema);
export type ConsoleSummaryListResponse = z.infer<typeof consoleSummaryListResponseSchema>;

const provenance = {
  id: idSchema,
  evidenceQuote: z.string(),
  grounding: groundingSchema,
  sourceDocumentId: idSchema.nullable(),
};

/** `GET /v1/console/summaries/:noticeId` — with the rows of the same public pass. */
export const consoleSummaryDetailSchema = consoleSummarySchema.extend({
  criteria: z.array(
    z.object({
      ...provenance,
      criterion: z.string(),
      weightPercent: z.number().min(0).max(100).nullable(),
    }),
  ),
  documents: z.array(z.object({ ...provenance, name: z.string() })),
});
export type ConsoleSummaryDetail = z.infer<typeof consoleSummaryDetailSchema>;

const summaryTextSchema = z.string().trim().min(1).max(6000);

/**
 * `POST /v1/console/summaries/:noticeId/review`. A correction rewrites what
 * the pass read — never a quote, which stays the source's own words — and is
 * only accepted with an approval; a rejection withholds the summary and must
 * say why.
 */
export const reviewSummaryBodySchema = z
  .object({
    decision: reviewDecisionSchema,
    note: z.string().trim().min(1).max(1000).optional(),
    scopeSummary: z
      .object({ en: summaryTextSchema, uz: summaryTextSchema, ru: summaryTextSchema })
      .optional(),
    criteria: z
      .array(
        z.object({
          id: idSchema,
          criterion: z.string().trim().min(1).max(500),
          weightPercent: z.number().min(0).max(100).nullable(),
        }),
      )
      .max(200)
      .optional(),
    documents: z
      .array(z.object({ id: idSchema, name: z.string().trim().min(1).max(300) }))
      .max(200)
      .optional(),
  })
  .refine((body) => body.decision !== 'rejected' || body.note !== undefined, {
    message: 'A rejection requires a note',
    path: ['note'],
  })
  .refine(
    (body) =>
      body.decision === 'approved' ||
      (body.scopeSummary === undefined &&
        body.criteria === undefined &&
        body.documents === undefined),
    { message: 'Corrections are only accepted with an approval', path: ['decision'] },
  );
export type ReviewSummaryBody = z.infer<typeof reviewSummaryBodySchema>;
