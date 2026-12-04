import type { EvidenceCheck, ExpertEvidence, ExpertMatch } from '@pintell/contracts';
import {
  type EvidencePosition,
  evidenceRequirements,
  evidenceRequirementsKey,
  gradeEvidence,
  type GroupWeights,
} from '@pintell/domain/matching';

import type { PositionChecks } from './expert-evidence.repository.js';

const IDLE: EvidenceCheck = { state: 'idle', failureCode: null };

/**
 * The matches of a position with the evidence a check found for them, the
 * checked ones first. A model read those profiles and quoted them, which
 * says more than titles and dates do: among them the better evidence stands
 * first, and the candidates nobody checked follow in the order the rules
 * gave them. A check made for another wording of the requirements is not
 * this position's and is not shown.
 */
export function withEvidence(
  position: EvidencePosition,
  matches: readonly ExpertMatch[],
  checks: PositionChecks | undefined,
  weights?: GroupWeights,
): { readonly matches: ExpertMatch[]; readonly evidenceCheck: EvidenceCheck } {
  if (checks === undefined) {
    return { matches: [...matches], evidenceCheck: IDLE };
  }
  const key = evidenceRequirementsKey(evidenceRequirements(position));
  const ranked = matches.map((match, place) => {
    const stored = checks.evidence.get(match.expert.id);
    if (stored?.requirementsKey !== key) {
      return { match, place, rank: null };
    }
    const graded = gradeEvidence(stored.items, weights);
    const evidence: ExpertEvidence = {
      score: graded.score,
      items: stored.items,
      model: stored.model,
      checkedAt: stored.checkedAt,
    };
    return { match: { ...match, evidence }, place, rank: graded };
  });
  ranked.sort((left, right) => {
    if (left.rank === null || right.rank === null) {
      return Number(left.rank === null) - Number(right.rank === null) || left.place - right.place;
    }
    return (
      right.rank.evidence - left.rank.evidence ||
      right.rank.score - left.rank.score ||
      left.place - right.place
    );
  });
  return { matches: ranked.map((entry) => entry.match), evidenceCheck: checks.run };
}

/** The matches of a position that no check for its present requirements has read. */
export function unchecked(matches: readonly ExpertMatch[]): string[] {
  return matches.filter((match) => match.evidence === null).map((match) => match.expert.id);
}
