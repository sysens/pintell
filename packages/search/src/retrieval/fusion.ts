/**
 * Merging ranked lists that do not share a scale (legacy D58).
 *
 * A cosine similarity and a `ts_rank_cd` are different quantities; averaging
 * them, thresholding them together or sorting one list holding both produces
 * an order that means nothing. Reciprocal Rank Fusion never reads either
 * score: it reads each hit's *position* in its own list and sums
 * `1 / (k + rank)` over the lists it appears in. Position is the one quantity
 * both arms produce on one scale with one meaning. A hit one arm ranked first
 * and the other missed entirely can still reach the top, which is the point:
 * each arm's failure (an identifier for the dense arm, a paraphrase for the
 * lexical one) is the other's ordinary case.
 */

/**
 * The smoothing constant the original paper measured. With k = 60 the gap
 * between first and second place is small enough that agreement across arms
 * outweighs one arm's confidence. Left alone until a gold set says otherwise.
 */
export const RRF_K = 60;

export type ArmName = 'dense' | 'lexical';

export interface RankedRun<T> {
  readonly arm: ArmName;
  /** Best first; each item at most once. */
  readonly items: readonly T[];
}

export interface Fused<T> {
  /** The item as the first run that produced it carried it. */
  readonly item: T;
  /** A fusion score: it orders this list and means nothing outside it. */
  readonly score: number;
  /** 1-based position in each run that returned the item. */
  readonly ranks: Readonly<Partial<Record<ArmName, number>>>;
}

export interface FusionOptions<T> {
  key: (item: T) => string;
  k?: number;
  /** Items kept after fusion; omitted keeps all. */
  limit?: number;
}

/**
 * Fuses runs into one list, best first. A run that did not return an item
 * contributes nothing to it — "this arm did not return it" is not evidence
 * that the arm ranked it last, so no rank is imputed.
 *
 * Ties keep the order in which items were first seen, runs visited in the
 * order given (the sort is stable): passing the dense run first means an exact
 * tie reads as the dense arm's ordering rather than an arbitrary one.
 */
export function reciprocalRankFusion<T>(
  runs: readonly RankedRun<T>[],
  options: FusionOptions<T>,
): Fused<T>[] {
  const k = options.k ?? RRF_K;
  if (!Number.isFinite(k) || k < 0) {
    throw new RangeError(`RRF k must be a non-negative number, got ${String(k)}`);
  }
  const entries = new Map<
    string,
    { item: T; score: number; ranks: Partial<Record<ArmName, number>> }
  >();
  for (const run of runs) {
    run.items.forEach((item, index) => {
      const key = options.key(item);
      const rank = index + 1;
      const entry = entries.get(key);
      if (entry === undefined) {
        entries.set(key, { item, score: 1 / (k + rank), ranks: { [run.arm]: rank } });
        return;
      }
      if (entry.ranks[run.arm] !== undefined) {
        // A ranked list with one item in two positions would count it twice.
        throw new RangeError(`Item ${key} appears twice in the ${run.arm} run`);
      }
      entry.score += 1 / (k + rank);
      entry.ranks[run.arm] = rank;
    });
  }
  const fused = [...entries.values()].sort((left, right) => right.score - left.score);
  return options.limit === undefined ? fused : fused.slice(0, options.limit);
}

/** One item per key, keeping the first. Order preserved. */
export function dedupeBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const item of items) {
    const id = key(item);
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    unique.push(item);
  }
  return unique;
}
