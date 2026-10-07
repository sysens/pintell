import {
  type AmbiguityFlag,
  type AppliesTo,
  type ConsultingAudience,
  type ConsultingSubcategory,
  type Declaration,
  type DocumentKind,
  type ExpressionNode,
  type ExtractionLayer,
  type Grounding,
  matchReasonSchema,
  matchScoreSchema,
  type NoticeSource,
  type OrganizationKind,
  type ReviewStatus,
  type TenderCategory,
  type VendorCapability,
} from '@pintell/contracts';
import type { complianceScores, matchScores } from '@pintell/db/schema';
import {
  assess,
  type Assessment,
  type ComplianceDocumentRules,
  DEFAULT_COMPLIANCE_RULES,
  type FxRates,
  isAwaitingReview,
  selectRequirements,
  singleBid,
  m3Rules,
} from '@pintell/domain/compliance';
import { scoreMatch } from '@pintell/domain/matching';
import { z } from 'zod';

/**
 * Version of the match scoring written to `match_scores.scorer_version`. Rows
 * of an older version are recomputed rather than trusted; bump it whenever
 * `scoreMatch` or the inputs assembled here change meaning.
 */
export const MATCH_SCORER_VERSION = 1;

export type ComplianceScoreRow = Omit<
  typeof complianceScores.$inferInsert,
  'organizationId' | 'noticeId'
>;
export type MatchScoreRow = Omit<typeof matchScores.$inferInsert, 'organizationId' | 'noticeId'>;

/** A stored requirement as scoring reads it; the expression is validated on read. */
export interface StoredRequirement {
  readonly id: string;
  readonly noticeId: string;
  readonly key: string;
  /** The criterion's stable identity; the vendor's answers are keyed by it. */
  readonly criterionId: string;
  readonly label: string;
  /** Typed by the column, but JSONB: validated again before the engine sees it. */
  readonly expression: ExpressionNode;
  readonly appliesTo: AppliesTo;
  readonly isMandatory: boolean;
  readonly importance: string | null;
  /** What the tender's wording leaves open: such a criterion is asked, not decided. */
  readonly ambiguityFlags: readonly AmbiguityFlag[];
  /** Records the AI similarity check judged the similar work this criterion asks for. */
  readonly similarRecords?: ReadonlySet<string> | undefined;
  readonly layer: ExtractionLayer;
  readonly grounding: Grounding;
  readonly reviewStatus: ReviewStatus;
  readonly evidenceQuote: string;
  /** The kind of the document it was read from as the notice links it; null for the notice body. */
  readonly sourceKind: DocumentKind | null;
  readonly runCreatedAt: Date;
}

export interface NoticeFacts {
  readonly id: string;
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly audience: ConsultingAudience | null;
  readonly countries: readonly string[];
  readonly estimatedValue: string | null;
  readonly currency: string | null;
  /** `YYYY-MM-DD`: "the last N years" of a criterion end before this year. */
  readonly publishedOn: string | null;
  /** The bank: its membership rule answers a nationality criterion. */
  readonly source: NoticeSource;
}

export interface OrganizationFacts {
  readonly kind: OrganizationKind | null;
  readonly capability: VendorCapability;
  readonly sectors: readonly TenderCategory[];
  readonly countries: readonly string[];
  /** The vendor's own answers, by criterion id. */
  readonly declarations: ReadonlyMap<string, Declaration>;
}

export interface NoticeScores {
  /** Null when no usable requirement exists: a missing row means "not assessed", not zero. */
  readonly compliance: ComplianceScoreRow | null;
  readonly match: MatchScoreRow;
  /** Stored rows withheld as unusable (unverified, blank, or a tree that no longer validates). */
  readonly invalidRequirements: number;
}

const explanationSchema = z.array(matchReasonSchema);

function complianceRow(assessment: Assessment, now: Date): ComplianceScoreRow {
  const { score } = assessment;
  return {
    status: assessment.status,
    score: score.score,
    ceiling: score.ceiling,
    earned: score.earned,
    openWeight: score.open,
    lost: score.lost,
    total: score.total,
    requirements: score.counts.total,
    satisfied: score.counts.satisfied,
    blocked: score.blocked,
    selfDeclared: assessment.selfDeclared,
    computedAt: now,
  };
}

/** The organization's answers keyed by the row ids the engine reads. */
function answersByRow(
  rows: readonly { readonly id: string; readonly criterionId: string }[],
  answers: ReadonlyMap<string, Declaration>,
): Map<string, Declaration> {
  const byRow = new Map<string, Declaration>();
  for (const row of rows) {
    const answer = answers.get(row.criterionId);
    if (answer !== undefined) {
      byRow.set(row.id, answer);
    }
  }
  return byRow;
}

/**
 * Pure: one organization against one tender. The rows are chosen by the one
 * selection the API's live assessment also uses (`selectRequirements`), so a
 * cached score and the page can never disagree; the match score takes the
 * assessment as its eligibility gate. Money is compared only through `fx`
 * (R8). Without a declared organization kind the audience gate is not
 * applied, and no criterion is exempted: an unknown kind is not a firm.
 */
export function scoreNotice(
  organization: OrganizationFacts,
  notice: NoticeFacts,
  requirements: readonly StoredRequirement[],
  fx: FxRates,
  now: Date,
  rules: ComplianceDocumentRules = DEFAULT_COMPLIANCE_RULES,
): NoticeScores {
  const selection = selectRequirements(requirements, rules);
  const assessable = selection.rows.map((row) => ({
    ...row,
    awaitingReview: isAwaitingReview(row),
  }));
  const assessment =
    assessable.length === 0
      ? null
      : assess(assessable, singleBid(organization.capability), {
          declarations: answersByRow(assessable, organization.declarations),
          fx,
          bidder: { audience: notice.audience, bidderKind: organization.kind },
          rules: m3Rules(notice.publishedOn, now, notice.source),
        });
  const amount = notice.estimatedValue === null ? Number.NaN : Number(notice.estimatedValue);
  const result = scoreMatch({
    tender: {
      category: notice.category,
      subcategory: notice.subcategory,
      audience: organization.kind === null ? null : notice.audience,
      countries: notice.countries,
      estimatedValue:
        notice.currency !== null && Number.isFinite(amount)
          ? { amount, currency: notice.currency }
          : null,
    },
    organization: {
      sectors: organization.sectors,
      countries: organization.countries,
      // Only read by the audience gate, which is off without a declared kind.
      kind: organization.kind ?? 'firm',
    },
    capability: organization.capability,
    assessment:
      assessment === null
        ? null
        : {
            status: assessment.status,
            score: assessment.score.score,
            ceiling: assessment.score.ceiling,
          },
    semanticSimilarity: null,
    fx,
    asOf: now,
  });
  return {
    compliance:
      assessment === null || assessment.status === 'unrated'
        ? null
        : complianceRow(assessment, now),
    match: {
      score: result.score,
      hardEligibilityPass: result.hardEligibilityPass,
      breakdown: matchScoreSchema.shape.breakdown.parse(result.breakdown),
      explanation: JSON.stringify(explanationSchema.parse(result.reasons)),
      scorerVersion: MATCH_SCORER_VERSION,
      computedAt: now,
    },
    invalidRequirements: selection.excluded.notFound,
  };
}
