import { MATCH_DIMENSIONS, type MatchDimension } from '@pintell/contracts';

import { scoreExperience } from './experience.js';
import { scoreFinancial } from './financial.js';
import { scoreGeography } from './geography.js';
import { scoreSector } from './sector.js';
import type {
  DimensionOutcome,
  DimensionScore,
  MatchAssessment,
  MatchInput,
  MatchReason,
  MatchResult,
} from './types.js';
import { MATCH_WEIGHTS, MAX_SCORE_WHEN_GATED } from './weights.js';

/**
 * Vendor-to-tender fit (technical task, Module 2).
 *
 * Four dimensions, each explained by reason codes the UI translates. A
 * dimension that cannot be measured is `null` and left out of the weighted
 * mean, never scored 0: an undeclared turnover is not a small one. `coverage`
 * says how much of the weight the score actually rests on.
 *
 * The compliance assessment, when present, is a gate rather than a fifth term:
 * a failed mandatory criterion caps the score, and it alone decides
 * `hardEligibilityPass`.
 */

const clamp = (value: number): number => Math.min(100, Math.max(0, Math.round(value)));

function eligibilityReason(assessment: MatchAssessment | null | undefined): MatchReason {
  if (assessment === null || assessment === undefined) {
    return { code: 'eligibility_unknown', params: { basis: 'not_assessed' } };
  }
  const params = {
    score: Math.round(assessment.score * 100),
    ceiling: Math.round(assessment.ceiling * 100),
  };
  switch (assessment.status) {
    case 'eligible':
      return { code: 'eligibility_passed', params };
    case 'blocked':
      return { code: 'eligibility_failed', params };
    case 'incomplete':
      return { code: 'eligibility_unknown', params };
    case 'unrated':
      return { code: 'no_requirements', params: {} };
  }
}

function hardEligibility(assessment: MatchAssessment | null | undefined): boolean | null {
  if (assessment?.status === 'blocked') {
    return false;
  }
  return assessment?.status === 'eligible' ? true : null;
}

const UNKNOWN_CODES: ReadonlySet<MatchReason['code']> = new Set([
  'sector_unknown',
  'experience_unknown',
  'geography_unknown',
  'financial_unknown',
  'financial_currency_mismatch',
  'eligibility_unknown',
]);

/**
 * Most decisive first: a failed or passed gate, then what was measured in
 * dimension-weight order, then what is still unknown (each unknown tells the
 * vendor what to supply).
 */
function orderReasons(
  eligibility: MatchReason,
  breakdown: Record<MatchDimension, DimensionScore>,
): MatchReason[] {
  const byWeight = [...MATCH_DIMENSIONS].sort(
    (left, right) => MATCH_WEIGHTS[right] - MATCH_WEIGHTS[left],
  );
  const measured = byWeight
    .flatMap((dimension) => breakdown[dimension].reasons)
    .filter((r) => !UNKNOWN_CODES.has(r.code));
  const unknown = byWeight
    .flatMap((dimension) => breakdown[dimension].reasons)
    .filter((r) => UNKNOWN_CODES.has(r.code));
  return UNKNOWN_CODES.has(eligibility.code)
    ? [...measured, eligibility, ...unknown]
    : [eligibility, ...measured, ...unknown];
}

/** Scores how well one vendor organization fits one tender. */
export function scoreMatch(input: MatchInput): MatchResult {
  const outcomes: Record<MatchDimension, DimensionOutcome> = {
    sector: scoreSector(input.tender, input.organization, input.semanticSimilarity),
    experience: scoreExperience(input.tender, input.capability, input.asOf),
    geography: scoreGeography(input.tender, input.organization, input.capability),
    financial: scoreFinancial(input.tender, input.capability, input.fx),
  };

  const weigh = (dimension: MatchDimension): DimensionScore => {
    const outcome = outcomes[dimension];
    const score = outcome.score === null ? null : clamp(outcome.score);
    return { score, weight: MATCH_WEIGHTS[dimension], reasons: outcome.reasons };
  };
  const breakdown: Record<MatchDimension, DimensionScore> = {
    sector: weigh('sector'),
    experience: weigh('experience'),
    geography: weigh('geography'),
    financial: weigh('financial'),
  };

  let known = 0;
  let weighted = 0;
  for (const dimension of MATCH_DIMENSIONS) {
    const { score, weight } = breakdown[dimension];
    if (score !== null) {
      known += weight;
      weighted += weight * score;
    }
  }
  const mean = known > 0 ? weighted / known : 0;

  const hardEligibilityPass = hardEligibility(input.assessment);
  const gated =
    hardEligibilityPass === false ||
    Object.values(outcomes).some((outcome) => outcome.gate !== undefined);
  const score = clamp(gated ? Math.min(mean, MAX_SCORE_WHEN_GATED) : mean);

  return {
    score,
    hardEligibilityPass,
    coverage: Math.round(known * 100) / 100,
    breakdown,
    reasons: orderReasons(eligibilityReason(input.assessment), breakdown),
  };
}
