import { z } from 'zod';

import { vendorCapabilitySchema } from '../../compliance/vendor-profile.js';
import {
  assessmentStatusSchema,
  declarationSchema,
  importanceSchema,
  notApplicableReasonSchema,
  requirementStandingSchema,
  unknownReasonSchema,
  verdictSchema,
  type UnknownReason,
  type Verdict,
} from '../../enums/compliance.js';
import { idSchema, isoDateTimeSchema, noticeIdSchema } from '../common.js';
import { decisionCardSchema } from './decision.js';
import {
  excludedCountsSchema,
  requirementGroupListSchema,
  requirementRowSchema,
} from './requirements.js';

const countSchema = z.number().int().nonnegative();
const weightSchema = z.number().nonnegative();
const fractionSchema = z.number().min(0).max(1);

/** One step of an evaluation and why it came out the way it did. */
export interface AssessmentTrace {
  label: string;
  verdict: Verdict;
  detail: string;
  unknownReason: UnknownReason | null;
  children: AssessmentTrace[];
}

export const assessmentTraceSchema: z.ZodType<AssessmentTrace> = z.lazy(() =>
  z.object({
    label: z.string(),
    verdict: verdictSchema,
    detail: z.string(),
    unknownReason: unknownReasonSchema.nullable(),
    children: z.array(assessmentTraceSchema),
  }),
);

/**
 * A declaration that would settle an `unknown`: a single value, a whole record
 * collection never declared, or records that exist but are blank in the field
 * the criterion filters on.
 */
export const missingInputSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('scalar'),
    key: z.string().min(1).max(64),
    label: z.string(),
    unit: z.string().nullable(),
  }),
  z.object({ kind: z.literal('collection'), entity: z.string().min(1).max(64), label: z.string() }),
  z.object({
    kind: z.literal('record_field'),
    entity: z.string().min(1).max(64),
    field: z.string().min(1).max(64),
    label: z.string(),
  }),
  /** Facts the bidder holds but has not proven: attach an evidence document (M3 §5). */
  z.object({
    kind: z.literal('evidence'),
    scope: z.enum(['scalar', 'records']),
    subject: z.string().min(1).max(64),
    records: z.number().int().positive(),
    label: z.string(),
  }),
]);
export type MissingInput = z.infer<typeof missingInputSchema>;

/** Which side produced the verdict, so the page can say "because you told us". */
export const VERDICT_DECIDERS = ['engine', 'declaration'] as const;
export const verdictDeciderSchema = z.enum(VERDICT_DECIDERS);
export type VerdictDecider = z.infer<typeof verdictDeciderSchema>;

/** A criterion, its verdict and enough working to recompute the verdict. */
export const assessedRequirementSchema = requirementRowSchema.extend({
  verdict: verdictSchema,
  /** What the engine concluded from the profile alone, before any declaration. */
  engineVerdict: verdictSchema,
  /**
   * `declaration` only where the engine could not decide (`engineVerdict:
   * unknown`): a yes/no settles an open question, it never overrules the profile.
   */
  decidedBy: verdictDeciderSchema,
  /** The vendor's own answer; null is "not answered", distinct from `no`. */
  declaration: declarationSchema.nullable(),
  /**
   * The answer contradicts a verdict the engine reached from the profile: the
   * engine's verdict stands, and the vendor should correct one or the other.
   */
  conflict: z.boolean().default(false),
  /** `counted` rows decide the status and the score; the others are only shown. */
  standing: requirementStandingSchema.default('counted'),
  /** Set exactly when `standing` is `not_applicable`. */
  notApplicableReason: notApplicableReasonSchema.nullable().default(null),
  /** Set exactly when `verdict` is `unknown`. */
  unknownReason: unknownReasonSchema.nullable(),
  /** Populated only for `unknown` verdicts. */
  missing: z.array(missingInputSchema),
  trace: assessmentTraceSchema,
});
export type AssessedRequirement = z.infer<typeof assessedRequirementSchema>;

/**
 * How ready the bid is, weighted by importance. `score` is what is
 * established (satisfied weight / total); `ceiling` is what settling every
 * unknown would reach. The gap between them is the work left; the gap from
 * `ceiling` to 1 is already lost. `status: blocked` is read before either.
 */
export const assessmentScoreSchema = z.object({
  score: fractionSchema,
  ceiling: fractionSchema,
  weights: z.object({
    earned: weightSchema,
    open: weightSchema,
    lost: weightSchema,
    total: weightSchema,
  }),
  byImportance: z.array(
    z.object({
      importance: importanceSchema,
      earned: weightSchema,
      total: weightSchema,
      count: countSchema,
    }),
  ),
});
export type AssessmentScore = z.infer<typeof assessmentScoreSchema>;

export const assessmentCountsSchema = z.object({
  /** Counted rows: `satisfied + failed + unknown`. */
  total: countSchema,
  satisfied: countSchema,
  failed: countSchema,
  unknown: countSchema,
  /** Mandatory failures only — a failed preference does not block a bid. */
  blockers: countSchema,
  /** Shown, not counted: the criterion cannot apply to this bidder. */
  notApplicable: countSchema.default(0),
  /** Shown, not counted: extracted with low confidence and waiting for an operator. */
  awaitingReview: countSchema.default(0),
  /** Counted rows settled by the vendor's own answer rather than the profile. */
  selfDeclared: countSchema.default(0),
  /** Answers that contradict the engine's verdict. */
  conflicts: countSchema.default(0),
});
export type AssessmentCounts = z.infer<typeof assessmentCountsSchema>;

export const declarationEntrySchema = z.object({
  requirementId: idSchema,
  answer: declarationSchema,
  updatedAt: isoDateTimeSchema,
});
export type DeclarationEntry = z.infer<typeof declarationEntrySchema>;

/** The result of assessing the active organization's profile against one tender. */
export const assessmentSchema = z.object({
  noticeId: noticeIdSchema,
  /** Read first: `unrated` means nothing was extracted, so no claim is made. */
  status: assessmentStatusSchema,
  /**
   * Null while a mandatory requirement is unknown — never coerce it to false.
   * Vacuously true when `status` is `unrated`.
   */
  hardEligibilityPass: z.boolean().nullable(),
  /** Share of requirements that reached a definite verdict. */
  coverage: fractionSchema,
  score: assessmentScoreSchema,
  counts: assessmentCountsSchema,
  /**
   * The status or the score rests on at least one of the vendor's own answers:
   * a claim the vendor will have to stand behind, not something we computed.
   */
  selfDeclared: z.boolean().default(false),
  isJointVenture: z.boolean(),
  groups: requirementGroupListSchema(assessedRequirementSchema),
  /** Gates, coverage and advice (M3 §4); null while nothing was extracted. */
  decision: decisionCardSchema.nullable(),
  declarations: z.array(declarationEntrySchema),
  excluded: excludedCountsSchema,
  /** The organization whose profile was assessed, so the page can say "assessed as". */
  profileName: z.string(),
  /** When the stored profile last changed; null for a what-if assessment. */
  profileUpdatedAt: isoDateTimeSchema.nullable(),
  assessedAt: isoDateTimeSchema,
});
export type Assessment = z.infer<typeof assessmentSchema>;

/** `POST /v1/tenders/:id/assessment` */
export const assessBodySchema = z.object({
  /** Read the joint-venture columns of the qualification matrix. */
  jointVenture: z.boolean().default(false),
  /** A what-if profile, assessed without being stored; omit to use the saved profile. */
  capability: vendorCapabilitySchema.optional(),
});
export type AssessBody = z.infer<typeof assessBodySchema>;

/**
 * `PUT /v1/tenders/:id/declarations` — answers to criteria, in one request so
 * the page state cannot depend on network ordering. `answer: null` withdraws a
 * previous answer. Ids are checked against this notice's own requirements.
 */
export const declarationsBodySchema = z.object({
  declarations: z
    .array(
      z.object({
        requirementId: idSchema,
        answer: declarationSchema.nullable(),
      }),
    )
    .min(1)
    .max(200)
    .refine(
      (entries) => new Set(entries.map((entry) => entry.requirementId)).size === entries.length,
      'Each requirement may be answered once per request',
    ),
  /** Must match the assessment being displayed; the response is recomputed with it. */
  jointVenture: z.boolean().default(false),
});
export type DeclarationsBody = z.infer<typeof declarationsBodySchema>;
