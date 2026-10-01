import { z } from 'zod';

import { reviewStatusSchema } from '../../enums/compliance.js';
import { evaluationPartSchema, factOriginSchema } from '../../enums/opportunity.js';
import { extractionStateSchema, matchReasonCodeSchema } from '../../enums/product.js';
import { idSchema, isoDateTimeSchema, localizedTextSchema, noticeIdSchema } from '../common.js';

/**
 * An evaluation criterion as the tender states it, with its weight when one is
 * given. `origin` `source_form` is a line of the bank's own evaluation table:
 * where the bank publishes one, its lines replace what extraction read, and
 * `evidenceQuote` is the line as the form prints it.
 */
export const evaluationCriterionSchema = z.object({
  criterion: z.string(),
  weightPercent: z.number().min(0).max(100).nullable(),
  /** Points the line is scored out of, when the bank scores in points. */
  maxPoints: z.number().nonnegative().nullable(),
  part: evaluationPartSchema.nullable(),
  /** The heading the line sits under ("International Consultants"). */
  group: z.string().nullable(),
  /** A minimum the line itself must reach, when one is set per line. */
  passThreshold: z.number().nonnegative().nullable(),
  /** What the bidder must submit to prove the line. */
  evidenceRequired: z.string().nullable(),
  origin: factOriginSchema,
  evidenceQuote: z.string().min(1),
  sourceDocumentId: idSchema.nullable(),
});
export type EvaluationCriterion = z.infer<typeof evaluationCriterionSchema>;

/** A document the bid must include. */
export const requiredDocumentSchema = z.object({
  name: z.string(),
  evidenceQuote: z.string().min(1),
  sourceDocumentId: idSchema.nullable(),
});
export type RequiredDocument = z.infer<typeof requiredDocumentSchema>;

/**
 * `GET /v1/tenders/:id/summary` — technical task Module 1 beside the
 * requirements. Fields are empty/null until `state` is `done`; below the
 * review threshold (confidence < 0.7) `reviewStatus` is `pending`.
 */
export const tenderScopeSummarySchema = z.object({
  noticeId: noticeIdSchema,
  state: extractionStateSchema,
  scopeSummary: localizedTextSchema.nullable(),
  evaluationCriteria: z.array(evaluationCriterionSchema),
  requiredDocuments: z.array(requiredDocumentSchema),
  extractionConfidence: z.number().min(0).max(1).nullable(),
  reviewStatus: reviewStatusSchema.nullable(),
  generatedAt: isoDateTimeSchema.nullable(),
});
export type TenderScopeSummary = z.infer<typeof tenderScopeSummarySchema>;

/**
 * A reason behind a match score. The client renders `code` as a translated
 * sentence and interpolates `params` (`{ "have": 2, "need": 3 }`).
 */
export const matchReasonSchema = z.object({
  code: matchReasonCodeSchema,
  params: z.record(z.string().min(1).max(32), z.union([z.string(), z.number()])),
});
export type MatchReason = z.infer<typeof matchReasonSchema>;

const percentScoreSchema = z.number().int().min(0).max(100);

export const matchDimensionScoreSchema = z.object({
  /** Null when the dimension could not be measured; it is then left out of the weighted mean, never scored 0. */
  score: percentScoreSchema.nullable(),
  reasons: z.array(matchReasonSchema),
});
export type MatchDimensionScore = z.infer<typeof matchDimensionScoreSchema>;

/** `GET /v1/tenders/:id/match` — technical task Module 2 for the active organization. */
export const matchScoreSchema = z.object({
  noticeId: noticeIdSchema,
  score: percentScoreSchema,
  /** Null while a mandatory requirement is still unknown — never read as false. */
  hardEligibilityPass: z.boolean().nullable(),
  breakdown: z.object({
    sector: matchDimensionScoreSchema,
    experience: matchDimensionScoreSchema,
    geography: matchDimensionScoreSchema,
    financial: matchDimensionScoreSchema,
  }),
  /** The headline reasons, most decisive first. */
  explanation: z.array(matchReasonSchema),
  /** Share of the total weight that could actually be measured (0–1); low coverage means a tentative score. */
  coverage: z.number().min(0).max(1),
  computedAt: isoDateTimeSchema,
});
export type MatchScore = z.infer<typeof matchScoreSchema>;
