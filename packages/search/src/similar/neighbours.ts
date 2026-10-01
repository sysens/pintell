import type { ConsultingSubcategory, TenderCategory } from '@pintell/contracts';

/**
 * Rows from an older method are ignored on read and recomputed.
 *
 * 1 — three representative passages (rarity × topicality), award chunks only,
 *     same category, and inside Consulting the same subcategory.
 */
export const SIMILAR_AWARDS_ALGO_VERSION = 1;

/**
 * Neighbours stored per notice. More than a panel shows, because the read
 * joins winners and drops every candidate without a named one — a notice
 * whose first four neighbours fail that test should still fill a panel.
 */
export const NEIGHBOURS_KEPT = 20;

/**
 * Award chunks scanned per query passage. Generous for the same reason: the
 * read discards much of what comes back, and a tight scan leaves a panel of two.
 */
export const NEIGHBOUR_SCAN = 200;

/** Cosine similarity floor for a neighbour (legacy `RAG_SCORE_THRESHOLD`). */
export const NEIGHBOUR_MIN_SIMILARITY = 0.5;

export interface NeighbourScope {
  category: TenderCategory;
  /** Required inside Consulting, null elsewhere. */
  subcategory: ConsultingSubcategory | null;
}

export type NeighbourEligibility =
  | { eligible: true; scope: NeighbourScope }
  | { eligible: false; reason: 'unclassified' | 'consulting_without_subcategory' };

/**
 * Which finished contracts can be "like" this tender at all.
 *
 * The direction is a precondition, not a score (legacy D37a): a supply award
 * in the same country reached a consulting tender's panel on nothing but
 * where and when, and the same two contracts appeared under every notice of
 * one country. An unclassified tender therefore gets no neighbours rather than
 * a list assembled from nothing.
 *
 * Inside Consulting the sub-direction is the direction (D37b): consulting is
 * a container for unrelated trades — audit, seismic survey, teacher training —
 * and an agricultural-finance tender was offered a 400 kV supervision
 * contract. `other` says the classifier could not tell, so it matches
 * nothing: if we cannot say what kind of consulting a tender is, we cannot say
 * which contracts are like it.
 */
export function neighbourEligibility(
  category: TenderCategory | null,
  subcategory: ConsultingSubcategory | null,
): NeighbourEligibility {
  if (category === null || category === 'unknown') {
    return { eligible: false, reason: 'unclassified' };
  }
  if (category !== 'consulting') {
    return { eligible: true, scope: { category, subcategory: null } };
  }
  if (subcategory === null || subcategory === 'other') {
    return { eligible: false, reason: 'consulting_without_subcategory' };
  }
  return { eligible: true, scope: { category, subcategory } };
}

export interface NeighbourHit {
  awardNoticeId: string;
  chunkId: string;
  /** Cosine similarity in [0, 1]. */
  score: number;
  passage: string;
}

/**
 * One row per award notice, keeping its best passage across every query
 * passage — the reader is shown the sentence that matched best; which of the
 * tender's sentences pulled it in is a detail of the search. Best first, ties
 * by notice id so a recomputation is reproducible.
 */
export function mergeNeighbours(runs: readonly (readonly NeighbourHit[])[]): NeighbourHit[] {
  const best = new Map<string, NeighbourHit>();
  for (const run of runs) {
    for (const hit of run) {
      const current = best.get(hit.awardNoticeId);
      if (current === undefined || hit.score > current.score) {
        best.set(hit.awardNoticeId, hit);
      }
    }
  }
  return [...best.values()].sort(
    (left, right) =>
      right.score - left.score || left.awardNoticeId.localeCompare(right.awardNoticeId),
  );
}

/** Cosine similarity as the 0–1 figure the contract carries. */
export function similarityScore(distance: number): number {
  return Math.min(1, Math.max(0, 1 - distance));
}

export interface WinnerRow {
  awardNoticeId: string;
  /** Normalised winner name (`companyNameKey`); null when the parser left none. */
  winnerKey: string | null;
}

/**
 * One row per winner, keeping its highest-scoring contract, cut to `limit`
 * afterwards. The panel's question is *who* won work like this; one firm
 * holding three of five rows with near-identical lots answers it three times
 * and crowds out the other answers (legacy, OP00460945).
 */
export function onePerWinner<T extends WinnerRow>(rows: readonly T[], limit: number): T[] {
  const seen = new Set<string>();
  const kept: T[] = [];
  for (const row of rows) {
    const key = row.winnerKey ?? `notice:${row.awardNoticeId}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    kept.push(row);
    if (kept.length >= limit) {
      break;
    }
  }
  return kept;
}
