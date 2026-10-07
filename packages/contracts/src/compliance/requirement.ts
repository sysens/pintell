import { z } from 'zod';

import {
  AMBIGUITY_FLAGS,
  ambiguityFlagSchema,
  appliesToSchema,
  importanceSchema,
  jvEvaluationSchema,
  requirementTierSchema,
} from '../enums/compliance.js';
import { evaluationPartSchema, positionAssessmentSchema } from '../enums/opportunity.js';
import { expressionNodeSchema } from './expression.js';
import { requirementKeySchema } from './requirement-keys.js';

/**
 * One extracted qualification criterion, before it is stored. Produced by every
 * extraction layer (rules or model) and re-validated at the pipeline boundary —
 * a layer proposes, the pipeline decides.
 *
 * `evidenceQuote` is verbatim source text and is never translated; labels are.
 */
export const requirementDraftSchema = z.object({
  key: requirementKeySchema,
  label: z.string().min(1).max(300),
  labelUz: z.string().min(1).max(300),
  labelRu: z.string().min(1).max(300),
  expression: expressionNodeSchema,
  appliesTo: appliesToSchema,
  isMandatory: z.boolean(),
  importance: importanceSchema,
  evidenceQuote: z.string().min(1).max(4000),
  /** The model's own confidence (0–1). Below the review threshold the row goes to operators. */
  confidence: z.number().min(0).max(1),
  /** Gate, minimum, graded or strategic (M3 §1); absent where a layer cannot tell. */
  tier: requirementTierSchema.optional(),
  /** What the wording leaves open; a flagged criterion is asked, not decided (M3 §3). */
  ambiguityFlags: z.array(ambiguityFlagSchema).max(AMBIGUITY_FLAGS.length).optional(),
});
export type RequirementDraft = z.infer<typeof requirementDraftSchema>;

/**
 * The selection's own rules, read once per tender beside its criteria (M3 §3,
 * "jv_rules", "submission"): they decide how to bid rather than who qualifies.
 * Every field is null where the text does not say, which is not the same as
 * "no" — an unstated JV rule is a question for the client, not a refusal.
 */
export const tenderRulesDraftSchema = z.object({
  /** QCBS, QBS, FBS, LCS, CQS… as the tender names it. */
  selectionMethod: z.string().min(1).max(40).nullable(),
  /** ISO 639-1 codes of the languages an EOI may be written in. */
  submissionLanguages: z.array(z.string().regex(/^[a-z]{2}$/)).max(5),
  jvAllowed: z.boolean().nullable(),
  jvEvaluation: jvEvaluationSchema.nullable(),
  subconsultantExperienceCounted: z.boolean().nullable(),
  oneEoiPerFirm: z.boolean().nullable(),
  /** Whether experts are scored at shortlisting (the WB template says they are not). */
  keyExpertsEvaluatedAtShortlist: z.boolean().nullable(),
  ambiguityFlags: z.array(ambiguityFlagSchema).max(AMBIGUITY_FLAGS.length),
  /** The sentences that state the rules, verbatim, for grounding and display. */
  evidenceQuotes: z.array(z.string().min(1).max(4000)).max(16),
});
export type TenderRulesDraft = z.infer<typeof tenderRulesDraftSchema>;

/** Rows extracted with less confidence than this are held for human review (TZ §2.4). */
export const REVIEW_CONFIDENCE_THRESHOLD = 0.7;

/** A named expert position the tender requires (not evaluable against a vendor profile). */
export const expertPositionDraftSchema = z.object({
  title: z.string().min(1).max(300),
  /** Slug from the expert taxonomy, or null when no role fits. */
  roleSlug: z.string().min(1).max(64).nullable(),
  count: z.number().int().min(1).max(100),
  isMandatory: z.boolean(),
  /** The minimum education and experience the position requires, in the document's words. */
  minimumQualifications: z.string().min(1).max(4000).nullable(),
  personMonths: z.number().nonnegative().max(1000).nullable(),
  assessment: positionAssessmentSchema.nullable(),
  evidenceQuote: z.string().min(1).max(4000),
});
export type ExpertPositionDraft = z.infer<typeof expertPositionDraftSchema>;

/** Technical-task Module 1 fields that sit beside the requirements. */
export const evaluationCriterionDraftSchema = z.object({
  criterion: z.string().min(1).max(500),
  weightPercent: z.number().min(0).max(100).nullable(),
  /** Firm experience (a "Part A"), key personnel (a "Part B"), approach or other. */
  part: evaluationPartSchema.nullable(),
  maxPoints: z.number().nonnegative().nullable(),
  /** A minimum the criterion itself must reach, when the document sets one per criterion. */
  passThreshold: z.number().nonnegative().nullable(),
  /** What the bidder must submit to prove it, in the document's words. */
  evidenceRequired: z.string().min(1).max(2000).nullable(),
  evidenceQuote: z.string().min(1).max(4000),
});
export type EvaluationCriterionDraft = z.infer<typeof evaluationCriterionDraftSchema>;

export const requiredDocumentDraftSchema = z.object({
  name: z.string().min(1).max(300),
  evidenceQuote: z.string().min(1).max(4000),
});
export type RequiredDocumentDraft = z.infer<typeof requiredDocumentDraftSchema>;
