import type {
  AmbiguityFlag,
  ExpertOrigin,
  ExpressionNode,
  RequirementTier,
} from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  real,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from './accounts.js';
import { timestamptz, updatedAt } from './columns.js';
import { extractionRuns, requirementKeys } from './compliance-runs.js';
import {
  appliesToEnum,
  evaluationPartEnum,
  importanceEnum,
  positionAssessmentEnum,
  reviewStatusEnum,
} from './enums.js';
import { expertTypes } from './experts.js';
import { extractionProvenance, provenanceIndexes } from './provenance.js';
import { notices } from './tenders.js';

/**
 * One qualification criterion extracted from one notice. The expression tree
 * is stored whole as JSONB (validated with the contracts schema on write): the
 * engine always loads the entire requirement, and a node/edge table would add
 * a join per evaluation for a query nobody runs.
 */
export const requirements = pgTable(
  'requirements',
  {
    id: uuid().primaryKey().defaultRandom(),
    ...extractionProvenance(),
    // Canonical key, or an `other:` key registered in requirement_keys first.
    key: text()
      .notNull()
      .references(() => requirementKeys.key, { onDelete: 'restrict', onUpdate: 'cascade' }),
    // The criterion's stable identity: a hash of the notice, the key and the
    // expression with its labels stripped. A re-read that finds the same
    // criterion gets the same id, so the vendor's answer and the operator's
    // review outlive the row (rows written before it carry their own row id).
    criterionId: text().notNull(),
    label: text().notNull(),
    labelUz: text().notNull(),
    labelRu: text().notNull(),
    expression: jsonb().$type<ExpressionNode>().notNull(),
    appliesTo: appliesToEnum().notNull().default('single'),
    isMandatory: boolean().notNull().default(true),
    // Orders the list and weights readiness; never an input to a verdict
    // (legacy D28).
    importance: importanceEnum().notNull(),
    // The model's own confidence. Below REVIEW_CONFIDENCE_THRESHOLD the row is
    // held for operator review.
    confidence: real().notNull(),
    // Gate, minimum, graded or strategic (M3 §1); null where the reading did not say.
    tier: text().$type<RequirementTier>(),
    // What the tender's wording leaves open: a flagged criterion is asked, not decided.
    ambiguityFlags: text()
      .array()
      .$type<AmbiguityFlag[]>()
      .notNull()
      .default(sql`'{}'::text[]`),
    reviewStatus: reviewStatusEnum().notNull().default('not_required'),
    reviewedByUserId: text().references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamptz(),
    reviewNote: text(),
  },
  (t) => [
    index('requirements_notice_key_idx').on(t.noticeId, t.key),
    index('requirements_criterion_idx').on(t.criterionId),
    index('requirements_key_idx').on(t.key),
    // The operators' review queue, oldest first.
    index('requirements_review_pending_idx')
      .on(t.createdAt)
      .where(sql`${t.reviewStatus} = 'pending'`),
    ...provenanceIndexes('requirements', t),
    check('requirements_confidence_range', sql`${t.confidence} between 0 and 1`),
    check(
      'requirements_tier',
      sql`${t.tier} is null or ${t.tier} in ('gate', 'minimum', 'graded', 'strategic')`,
    ),
  ],
);

/**
 * An expert position the tender names. Stored beside requirements, never
 * inside a verdict: nothing in a vendor profile answers "do you have a
 * Resettlement Specialist", so as a requirement it would be permanently
 * unknown (legacy D20).
 */
export const expertPositions = pgTable(
  'expert_positions',
  {
    id: uuid().primaryKey().defaultRandom(),
    ...extractionProvenance(),
    // The position as the document names it; survives a taxonomy that cannot file it.
    title: text().notNull(),
    // Retiring a role must not delete the evidence that tenders asked for it.
    roleSlug: text().references(() => expertTypes.slug, { onDelete: 'set null' }),
    count: smallint().notNull().default(1),
    isMandatory: boolean().notNull().default(true),
    // The minimum education and experience, in the document's words; null when it states none.
    minimumQualifications: text(),
    personMonths: real(),
    // Scored or pass/fail; null when the document does not say.
    assessment: positionAssessmentEnum(),
    // What a Request for Proposals or its Terms of Reference adds (contracts
    // `positionProfileShape`). Null wherever the document is silent.
    // The code as printed ("K-1"); documents repeat and skip codes, so never a key.
    code: text(),
    // The list the position sits in when the team is split ("Design", "Supervision").
    staffGroup: text(),
    isKeyExpert: boolean(),
    expertOrigin: text().$type<ExpertOrigin>(),
    isTeamLeader: boolean().notNull().default(false),
    // The points the evaluation gives this position (Data Sheet 21.1).
    maxPoints: real(),
    education: text(),
    generalExperienceYears: smallint(),
    specificExperienceYears: smallint(),
    specificExperience: text(),
    // The fewest similar assignments, and the shortest each must have lasted (years).
    similarAssignments: smallint(),
    similarAssignmentYears: real(),
    languageRequirements: text(),
  },
  (t) => [
    index('expert_positions_notice_idx').on(t.noticeId),
    index('expert_positions_role_idx').on(t.roleSlug),
    ...provenanceIndexes('expert_positions', t),
    check('expert_positions_count_positive', sql`${t.count} >= 1`),
    check(
      'expert_positions_person_months_range',
      sql`${t.personMonths} is null or ${t.personMonths} >= 0`,
    ),
    check(
      'expert_positions_expert_origin',
      sql`${t.expertOrigin} is null or ${t.expertOrigin} in ('international', 'national')`,
    ),
    check(
      'expert_positions_profile_positive',
      sql`(${t.maxPoints} is null or ${t.maxPoints} > 0) and (${t.generalExperienceYears} is null or ${t.generalExperienceYears} >= 1) and (${t.specificExperienceYears} is null or ${t.specificExperienceYears} >= 1) and (${t.similarAssignments} is null or ${t.similarAssignments} >= 1) and (${t.similarAssignmentYears} is null or ${t.similarAssignmentYears} > 0)`,
    ),
  ],
);

/** An evaluation criterion and its weight (technical task Module 1, R10). */
export const evaluationCriteria = pgTable(
  'evaluation_criteria',
  {
    id: uuid().primaryKey().defaultRandom(),
    ...extractionProvenance(),
    criterion: text().notNull(),
    // Null when the document names the criterion without a weight.
    weightPercent: real(),
    // Firm experience (a "Part A"), key personnel (a "Part B"), approach or other.
    part: evaluationPartEnum(),
    maxPoints: real(),
    // A minimum this criterion alone must reach, when the document sets one.
    passThreshold: real(),
    // What the bidder must submit as proof, in the document's words.
    evidenceRequired: text(),
    // Position in the document, so the list reads in the tender's own order.
    ordinal: smallint().notNull().default(0),
  },
  (t) => [
    index('evaluation_criteria_notice_idx').on(t.noticeId, t.ordinal),
    ...provenanceIndexes('evaluation_criteria', t),
    check(
      'evaluation_criteria_weight_range',
      sql`${t.weightPercent} is null or ${t.weightPercent} between 0 and 100`,
    ),
    check(
      'evaluation_criteria_points_non_negative',
      sql`(${t.maxPoints} is null or ${t.maxPoints} >= 0) and (${t.passThreshold} is null or ${t.passThreshold} >= 0)`,
    ),
  ],
);

/** A document the bidder must submit (technical task Module 1, R10). */
export const requiredDocuments = pgTable(
  'required_documents',
  {
    id: uuid().primaryKey().defaultRandom(),
    ...extractionProvenance(),
    name: text().notNull(),
    ordinal: smallint().notNull().default(0),
  },
  (t) => [
    index('required_documents_notice_idx').on(t.noticeId, t.ordinal),
    ...provenanceIndexes('required_documents', t),
  ],
);

/**
 * Scope-of-work summary and the notice-level extraction confidence. A notice
 * below the review threshold is queued for operators (technical task §2.4).
 */
export const noticeSummaries = pgTable(
  'notice_summaries',
  {
    noticeId: text()
      .primaryKey()
      .references(() => notices.id, { onDelete: 'cascade' }),
    scopeSummary: text().notNull(),
    scopeSummaryUz: text(),
    scopeSummaryRu: text(),
    extractionConfidence: real(),
    reviewStatus: reviewStatusEnum().notNull().default('not_required'),
    reviewedByUserId: text().references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamptz(),
    reviewNote: text(),
    runId: uuid().references(() => extractionRuns.id, { onDelete: 'set null' }),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('notice_summaries_review_pending_idx')
      .on(t.updatedAt)
      .where(sql`${t.reviewStatus} = 'pending'`),
    index('notice_summaries_run_idx').on(t.runId),
    check(
      'notice_summaries_confidence_range',
      sql`${t.extractionConfidence} is null or ${t.extractionConfidence} between 0 and 1`,
    ),
  ],
);
