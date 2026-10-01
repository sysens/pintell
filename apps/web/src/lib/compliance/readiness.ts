import type { AssessmentScore, AssessmentStatus, Importance } from '@pintell/contracts';

export type ReadinessNote = 'blocked' | 'open' | 'settled';

export interface ReadinessView {
  /** Share already established (satisfied weight / total). */
  established: number;
  /** Share reachable by settling every unknown; the rest is already lost. */
  reachable: number;
  /** Bar segments as shares of the whole track; they add up to 1. */
  segments: { earned: number; open: number; lost: number };
  note: ReadinessNote;
  blocked: boolean;
  /** Importance levels that carry criteria, each with its own established share. */
  byImportance: readonly { importance: Importance; established: number; count: number }[];
}

const ORDER: readonly Importance[] = ['high', 'medium', 'low'];
const EPSILON = 0.001;

/**
 * The readiness meter's figures, read straight from the server's score:
 * nothing is re-weighted here (the weights depend on importance rules the
 * client does not own). Two fractions are always shown — what is established
 * and what is still reachable — because either alone misleads: the ceiling
 * flatters a blocked bid, the score alone condemns one nobody has answered.
 * Null when nothing was extracted: a vacuous 100% or a 0% would both lie.
 */
export function readinessView(
  score: AssessmentScore,
  status: AssessmentStatus,
): ReadinessView | null {
  const { earned, open, lost, total } = score.weights;
  if (total <= 0 || status === 'unrated') {
    return null;
  }
  const blocked = status === 'blocked';
  const reachableGap = score.ceiling - score.score;
  return {
    established: score.score,
    reachable: score.ceiling,
    segments: { earned: earned / total, open: open / total, lost: lost / total },
    note: blocked ? 'blocked' : reachableGap > EPSILON ? 'open' : 'settled',
    blocked,
    byImportance: ORDER.flatMap((importance) => {
      const level = score.byImportance.find((entry) => entry.importance === importance);
      if (level === undefined || level.count === 0 || level.total <= 0) {
        return [];
      }
      return [{ importance, established: level.earned / level.total, count: level.count }];
    }),
  };
}
