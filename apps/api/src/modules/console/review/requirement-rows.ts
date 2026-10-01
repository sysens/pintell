import {
  type ConsoleRequirement,
  defaultRequirementGroup,
  expressionNodeSchema,
  type ExtractionLayer,
  type Grounding,
  type Importance,
  type AppliesTo,
  type ReviewStatus,
} from '@pintell/contracts';
import { requirements, notices, users } from '@pintell/db/schema';
import { describe } from '@pintell/domain/compliance';
import { alias } from 'drizzle-orm/pg-core';

export const requirementReviewer = alias(users, 'requirement_reviewer');

/** The columns `toConsoleRequirement` reads; join `notices` and `requirementReviewer`. */
export const requirementColumns = {
  id: requirements.id,
  noticeId: requirements.noticeId,
  noticeTitle: notices.title,
  noticeCountry: notices.country,
  noticeDeadlineDate: notices.deadlineDate,
  layer: requirements.layer,
  key: requirements.key,
  label: requirements.label,
  labelUz: requirements.labelUz,
  labelRu: requirements.labelRu,
  expression: requirements.expression,
  appliesTo: requirements.appliesTo,
  isMandatory: requirements.isMandatory,
  importance: requirements.importance,
  grounding: requirements.grounding,
  reviewStatus: requirements.reviewStatus,
  confidence: requirements.confidence,
  evidenceQuote: requirements.evidenceQuote,
  sourceDocumentId: requirements.sourceDocumentId,
  ownerOrganizationId: requirements.ownerOrganizationId,
  runId: requirements.runId,
  createdAt: requirements.createdAt,
  reviewedAt: requirements.reviewedAt,
  reviewNote: requirements.reviewNote,
  reviewerId: requirementReviewer.id,
  reviewerName: requirementReviewer.fullName,
};

export interface RequirementRow {
  readonly id: string;
  readonly noticeId: string;
  readonly noticeTitle: string | null;
  readonly noticeCountry: string | null;
  readonly noticeDeadlineDate: string | null;
  readonly layer: ExtractionLayer;
  readonly key: string;
  readonly label: string;
  readonly labelUz: string;
  readonly labelRu: string;
  /** JSONB: validated here, never trusted as typed. */
  readonly expression: object;
  readonly appliesTo: AppliesTo;
  readonly isMandatory: boolean;
  readonly importance: Importance;
  readonly grounding: Grounding;
  readonly reviewStatus: ReviewStatus;
  readonly confidence: number;
  readonly evidenceQuote: string;
  readonly sourceDocumentId: string | null;
  readonly ownerOrganizationId: string | null;
  readonly runId: string | null;
  readonly createdAt: Date;
  readonly reviewedAt: Date | null;
  readonly reviewNote: string | null;
  readonly reviewerId: string | null;
  readonly reviewerName: string | null;
}

/**
 * A stored requirement as operators audit it, or null when its expression no
 * longer validates (the caller logs and leaves it out: a row that cannot be
 * described cannot be reviewed either). The description is rendered by the
 * same code that evaluates the expression.
 */
export function toConsoleRequirement(row: RequirementRow): ConsoleRequirement | null {
  const expression = expressionNodeSchema.safeParse(row.expression);
  if (!expression.success) {
    return null;
  }
  return {
    id: row.id,
    noticeId: row.noticeId,
    noticeTitle: row.noticeTitle ?? '',
    noticeCountry: row.noticeCountry,
    noticeDeadlineDate: row.noticeDeadlineDate,
    layer: row.layer,
    key: row.key,
    group: defaultRequirementGroup(row.key),
    labels: { uz: row.labelUz, en: row.label, ru: row.labelRu },
    description: describe(expression.data).text,
    expression: expression.data,
    appliesTo: row.appliesTo,
    isMandatory: row.isMandatory,
    importance: row.importance,
    grounding: row.grounding,
    reviewStatus: row.reviewStatus,
    confidence: Math.min(1, Math.max(0, row.confidence)),
    evidenceQuote: row.evidenceQuote,
    sourceDocumentId: row.sourceDocumentId,
    ownerOrganizationId: row.ownerOrganizationId,
    runId: row.runId,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewedBy: row.reviewerId === null ? null : { id: row.reviewerId, name: row.reviewerName },
    reviewNote: row.reviewNote,
  };
}
