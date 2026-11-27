import { z } from 'zod';

import { expressionNodeSchema } from '../../compliance/expression.js';
import { isCanonicalKey, type CanonicalRequirementKey } from '../../compliance/requirement-keys.js';
import {
  appliesToSchema,
  extractionLayerSchema,
  importanceSchema,
  reviewStatusSchema,
} from '../../enums/compliance.js';
import { scanCheckSchema } from '../../enums/documents.js';
import {
  extractionStateSchema,
  requirementGroupSchema,
  type RequirementGroup,
  requirementSectionSchema,
} from '../../enums/product.js';
import { idSchema, isoDateTimeSchema, localizedTextSchema, noticeIdSchema } from '../common.js';

const countSchema = z.number().int().nonnegative();

/**
 * A requirement key as stored: a canonical key, an `other:` key awaiting
 * review, or a key operators added to the vocabulary at runtime (R9). The
 * extraction pipeline itself only ever emits `requirementKeySchema` keys.
 */
export const storedRequirementKeySchema = z
  .string()
  .regex(/^(?:other:)?[a-z][a-z0-9_]{1,56}$/, 'Expected a requirement key');
export type StoredRequirementKey = z.infer<typeof storedRequirementKeySchema>;

/** Default section of each canonical key; runtime keys carry their group in the vocabulary. */
export const REQUIREMENT_KEY_GROUPS: Readonly<Record<CanonicalRequirementKey, RequirementGroup>> = {
  annual_turnover_avg: 'financial',
  liquid_assets: 'financial',
  financial_resources_access: 'financial',
  audited_financial_statements_years: 'financial',
  bid_security: 'financial',
  general_experience_years: 'experience',
  similar_contracts_count: 'experience',
  specific_experience: 'experience',
  key_experts: 'experience',
  equipment: 'experience',
  legal_registration: 'eligibility',
  nationality_eligibility: 'eligibility',
  not_debarred: 'eligibility',
  no_conflict_of_interest: 'eligibility',
  pending_litigation: 'eligibility',
  historical_non_performance: 'eligibility',
  manufacturer_authorization: 'eligibility',
  local_presence: 'eligibility',
  quality_certification: 'quality',
  environmental_certification: 'quality',
  professional_license: 'quality',
  academic_degree: 'quality',
  language_proficiency: 'quality',
};

/** The section a canonical key belongs to; anything else is `other` until an operator files it. */
export function defaultRequirementGroup(key: string): RequirementGroup {
  return isCanonicalKey(key) ? REQUIREMENT_KEY_GROUPS[key] : 'other';
}

/**
 * One criterion as a vendor sees it. Only rows whose quote was found verbatim
 * in the source (`grounding: verified`) and that no operator rejected reach
 * this shape; the rest are counted in `excluded`.
 */
export const requirementRowSchema = z.object({
  id: idSchema,
  key: storedRequirementKeySchema,
  labels: localizedTextSchema,
  /** The expression rendered as a sentence in the request locale, by the same code that evaluates it. */
  description: z.string(),
  expression: expressionNodeSchema,
  importance: importanceSchema,
  isMandatory: z.boolean(),
  appliesTo: appliesToSchema,
  layer: extractionLayerSchema,
  grounding: z.literal('verified'),
  /** Verbatim source text, never translated. */
  evidenceQuote: z.string().min(1),
  /** Null when the quote comes from the notice body. */
  sourceDocumentId: idSchema.nullable(),
  /**
   * For a quote read from a transcribed scan: whether a second reading of its
   * page gives the same words. Null or absent for any other source, where the
   * quote is the document's own text.
   */
  scanCheck: scanCheckSchema.nullable().optional(),
  section: requirementSectionSchema,
  confidence: z.number().min(0).max(1),
  /** `pending` rows are shown flagged as "awaiting review" and take no part in a verdict. */
  reviewStatus: reviewStatusSchema.exclude(['rejected']),
  /** Read from the viewer's organization's private upload; nobody else sees it. */
  isPrivate: z.boolean(),
});
export type RequirementRow = z.infer<typeof requirementRowSchema>;

/**
 * Rows that exist but take no part. `notFound` is the hallucination signal —
 * shown as a count so a thin list cannot pass for a complete one, never as content.
 */
export const excludedCountsSchema = z.object({
  notFound: countSchema,
  superseded: countSchema,
  rejected: countSchema,
  /** Quote found, but a number of the criterion is not in it (`grounding: value_mismatch`). */
  valueMismatch: countSchema.default(0),
});
export type ExcludedCounts = z.infer<typeof excludedCountsSchema>;

/** Where extraction stands for one notice. */
export const extractionProgressSchema = z.object({
  state: extractionStateSchema,
  layers: z.array(extractionLayerSchema),
  lastRunAt: isoDateTimeSchema.nullable(),
});
export type ExtractionProgress = z.infer<typeof extractionProgressSchema>;

export function requirementGroupListSchema<Row extends z.ZodType>(row: Row) {
  return z.array(
    z.object({
      group: requirementGroupSchema,
      requirements: z.array(row).min(1),
    }),
  );
}

/** `GET /v1/tenders/:id/requirements` — groups in display order, empty groups omitted. */
export const tenderRequirementsSchema = z.object({
  noticeId: noticeIdSchema,
  extraction: extractionProgressSchema,
  groups: requirementGroupListSchema(requirementRowSchema),
  excluded: excludedCountsSchema,
  /** Whether a readable source exists (otherwise the page offers uploads). */
  canExtract: z.boolean(),
  /**
   * Where the ToR was read from: a readable document (an RFP section counts
   * when `rfpInTor`), or the bank's own form (a ToR tab of its notice page).
   * Null: the requirements cover the notice alone, as the ToR usually reaches
   * only shortlisted firms.
   */
  torSource: z.enum(['document', 'form']).nullable(),
  /** The operator switch RFP_IN_TOR_COMPLIANCE: RFP sections are read as part of the ToR. */
  rfpInTor: z.boolean(),
});
export type TenderRequirements = z.infer<typeof tenderRequirementsSchema>;
