import {
  type MatchReason,
  matchReasonSchema,
  type MatchScore,
  matchScoreSchema,
  type TenderCategory,
  type ConsultingAudience,
  type ConsultingSubcategory,
} from '@pintell/contracts';
import type { Assessment, FxRates } from '@pintell/domain/compliance';
import { type MatchResult, scoreMatch } from '@pintell/domain/matching';
import { z } from 'zod';

import { MATCH_SCORER_VERSION, type MatchScoreRow } from './scores.repository.js';
import type { VendorFacts } from './vendor.repository.js';

/** The notice columns a match score reads. */
export interface MatchNotice {
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly audience: ConsultingAudience | null;
  readonly country: string | null;
  readonly countries: readonly string[];
  readonly estimatedValue: string | null;
  readonly currency: string | null;
}

const explanationSchema = z.array(matchReasonSchema);

/**
 * Module 2 for one organization and one tender, from the same inputs the
 * worker's `recompute-scores` job assembles (apps/worker score-notice.ts), so
 * a score read here and a score cached by the job agree. Without a declared
 * organization kind the audience gate is not applied: an unknown kind is not
 * a firm. Money is compared only through `fx` (R8).
 */
export function scoreFor(
  notice: MatchNotice,
  vendor: Pick<VendorFacts, 'kind' | 'sectors' | 'countries' | 'capability'>,
  assessment: Pick<Assessment, 'status' | 'score' | 'results'> | null,
  fx: FxRates,
  now: Date,
): MatchResult {
  const amount = notice.estimatedValue === null ? Number.NaN : Number(notice.estimatedValue);
  const countries =
    notice.countries.length > 0
      ? notice.countries
      : notice.country === null
        ? []
        : [notice.country];
  return scoreMatch({
    tender: {
      category: notice.category,
      subcategory: notice.subcategory,
      audience: vendor.kind === null ? null : notice.audience,
      countries,
      estimatedValue:
        notice.currency !== null && Number.isFinite(amount)
          ? { amount, currency: notice.currency }
          : null,
    },
    organization: {
      sectors: vendor.sectors,
      countries: vendor.countries,
      // Only read by the audience gate, which is off without a declared kind.
      kind: vendor.kind ?? 'firm',
    },
    capability: vendor.capability,
    assessment:
      assessment === null || assessment.results.length === 0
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
}

function reasons(list: MatchResult['reasons']): MatchReason[] {
  return list.map((reason) => ({ code: reason.code, params: { ...reason.params } }));
}

export function toMatchView(noticeId: string, result: MatchResult, computedAt: Date): MatchScore {
  const dimension = (name: keyof MatchResult['breakdown']) => ({
    score: result.breakdown[name].score,
    reasons: reasons(result.breakdown[name].reasons),
  });
  return {
    noticeId,
    score: result.score,
    hardEligibilityPass: result.hardEligibilityPass,
    breakdown: {
      sector: dimension('sector'),
      experience: dimension('experience'),
      geography: dimension('geography'),
      financial: dimension('financial'),
    },
    explanation: reasons(result.reasons),
    coverage: result.coverage,
    computedAt: computedAt.toISOString(),
  };
}

/** The `match_scores` cache row, in the shape the worker writes. */
export function toMatchRow(result: MatchResult, computedAt: Date): MatchScoreRow {
  return {
    score: result.score,
    hardEligibilityPass: result.hardEligibilityPass,
    breakdown: matchScoreSchema.shape.breakdown.parse(result.breakdown),
    explanation: JSON.stringify(explanationSchema.parse(result.reasons)),
    scorerVersion: MATCH_SCORER_VERSION,
    computedAt,
  };
}
