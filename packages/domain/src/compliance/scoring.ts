import { IMPORTANCE_LEVELS, type Importance, type Verdict } from '@pintell/contracts';

/**
 * How ready a bid is, as one number — weighted by what each criterion decides.
 *
 * The obvious number, the fraction of rows satisfied, misleads at the only
 * moment it matters: nine formalities met and the turnover gate failed is not
 * "90% ready". So the fraction is over weight, not rows, and three properties
 * hold:
 *
 * - only a satisfied criterion fills the bar — an unknown is a question still
 *   open, not progress;
 * - what is still open is reported apart from what is lost: `ceiling` is the
 *   score reachable by settling everything open, so `score → ceiling` is the
 *   work left and `ceiling → 1` is what is already gone;
 * - the percentage never speaks over the verdict: `blocked` says a mandatory
 *   criterion failed, and a bid can be 85% established and impossible.
 */

/** Unjudged or unrecognised importance counts as this — the level the extraction prompt calls the default. */
export const DEFAULT_IMPORTANCE: Importance = 'medium';

/**
 * What one criterion at each level is worth. A product decision, not a fact
 * about procurement — no regulation weights qualification criteria. At 5:1 one
 * missed gate needs five satisfied preferences to offset it, more than most
 * tenders contain; a `low` still moves the bar, so answering preferences is
 * visibly worth doing; `medium` sits nearer `high` because it is what most
 * rows carry.
 */
export const IMPORTANCE_WEIGHTS: Readonly<Record<Importance, number>> = {
  high: 5,
  medium: 3,
  low: 1,
};

/** The level a stored value counts as. Never throws; never drops a row. */
export function importanceLevel(importance: string | null | undefined): Importance {
  const level = (importance ?? '').trim().toLowerCase();
  return IMPORTANCE_LEVELS.find((known) => known === level) ?? DEFAULT_IMPORTANCE;
}

/**
 * What one criterion contributes. An unrecognised level lands on the default
 * rather than zero: zero would drop the criterion out of numerator and
 * denominator alike — a requirement silently vanishing from a percentage
 * shown to a vendor.
 */
export function weightOf(importance: string | null | undefined): number {
  return IMPORTANCE_WEIGHTS[importanceLevel(importance)];
}

export interface ScoreRow {
  readonly importance: string | null | undefined;
  readonly verdict: Verdict;
  readonly isMandatory: boolean;
}

export interface LevelWeights {
  readonly earned: number;
  readonly total: number;
  readonly count: number;
}

export interface ReadinessScore {
  /** Weight satisfied over total weight, in [0, 1]. */
  readonly score: number;
  /** The score if everything still unknown were satisfied. */
  readonly ceiling: number;
  readonly earned: number;
  readonly open: number;
  readonly lost: number;
  readonly total: number;
  readonly counts: {
    readonly satisfied: number;
    readonly failed: number;
    readonly unknown: number;
    readonly total: number;
  };
  /** Which half is missing: "the formalities are answered and none of the gates". */
  readonly byImportance: Readonly<Record<Importance, LevelWeights>>;
  /** A mandatory criterion actually failed. Read before the percentage. */
  readonly blocked: boolean;
}

/**
 * Weighs assessed criteria into one readiness figure.
 *
 * An empty set scores 0 with a ceiling of 0, not 1. The vacuous answer would
 * put "100% ready" on a tender nobody has read — the single most misleading
 * thing the page could show. Callers tell the case apart by `total === 0`,
 * and the assessment already says `unrated`.
 */
export function scoreRows(rows: Iterable<ScoreRow>): ReadinessScore {
  let earned = 0;
  let open = 0;
  let lost = 0;
  let blocked = false;
  const counts = { satisfied: 0, failed: 0, unknown: 0, total: 0 };
  const byImportance: Record<Importance, { earned: number; total: number; count: number }> = {
    high: { earned: 0, total: 0, count: 0 },
    medium: { earned: 0, total: 0, count: 0 },
    low: { earned: 0, total: 0, count: 0 },
  };

  for (const row of rows) {
    const level = importanceLevel(row.importance);
    const weight = IMPORTANCE_WEIGHTS[level];
    const bucket = byImportance[level];
    counts.total += 1;
    bucket.total += weight;
    bucket.count += 1;
    counts[row.verdict] += 1;
    if (row.verdict === 'satisfied') {
      earned += weight;
      bucket.earned += weight;
    } else if (row.verdict === 'failed') {
      lost += weight;
      // Only a mandatory failure blocks: a failed preference is a real verdict
      // worth showing, and it stops nobody bidding.
      blocked ||= row.isMandatory;
    } else {
      open += weight;
    }
  }

  const total = earned + open + lost;
  return {
    score: total === 0 ? 0 : earned / total,
    ceiling: total === 0 ? 0 : (earned + open) / total,
    earned,
    open,
    lost,
    total,
    counts,
    byImportance,
    blocked,
  };
}
