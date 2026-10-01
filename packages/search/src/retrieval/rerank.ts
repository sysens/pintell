import type { Reranker } from '@pintell/ai/rerank';
import { ensureError } from '@pintell/contracts';

/**
 * A second, sharper read of the candidates (legacy D59, parity L-41).
 *
 * Retrieval scores a passage by the distance between two vectors computed
 * without ever seeing each other. A cross-encoder reads question and passage
 * together — far too expensive for the corpus, affordable for twenty
 * candidates. The backends live in `@pintell/ai/rerank` and none is on by
 * default: a rerank model is a decision about cost and a third party.
 *
 * What a reranker may decide: order and truncation. It never edits or merges
 * a passage, never scores a claim, and its number reaches no verdict. It runs
 * over selected passages and never over record sources — a relevance model
 * must not be able to discard the only source that can answer "what is open
 * right now".
 */
export type { Reranker };

export interface RerankCandidate {
  title: string;
  content: string;
}

/** Passages kept after a rerank that actually ran (the brief's 3–5; five, so a range stays a range). */
export const RERANK_TOP_N = 5;

/**
 * Characters of one passage sent to the reranker. A cross-encoder truncates
 * anyway; cutting here keeps the truncation visible in one place and stops one
 * pathological table from spending the request.
 */
export const RERANK_DOCUMENT_MAX_CHARS = 2_000;

/**
 * What the reranker reads: the title travels with the passage because a chunk
 * from the middle of a bidding document often does not name its subject. It
 * is a prefix for scoring only, never shown to the reader.
 */
export function rerankDocument(candidate: RerankCandidate): string {
  const title = candidate.title.trim();
  const content = candidate.content.trim();
  return (title === '' ? content : `${title}. ${content}`).slice(0, RERANK_DOCUMENT_MAX_CHARS);
}

export interface RerankOutcome<T> {
  items: T[];
  /** Aligned with `items`; null when no reranker ran. Never mixed into retrieval's own score. */
  scores: number[] | null;
  /** Candidates the rerank cut; zero unless a reranker ran. */
  dropped: number;
  /** Why the candidates came back in retrieval order, when a configured reranker failed. */
  error: Error | null;
}

/**
 * The candidates reordered and cut to `topN` — or unchanged. Truncation happens
 * only when a reranker actually ran: cutting to five on fused rank alone would
 * take the brief's number without the machinery that earns it.
 *
 * Never fatal: a failed backend or a response with the wrong number of scores
 * returns the input in retrieval order with the error attached. A count
 * mismatch cannot be zipped — every score after the gap would land on the
 * wrong passage, and a wrong score is still a number.
 */
export async function rerankCandidates<T extends RerankCandidate>(
  reranker: Reranker | null,
  query: string,
  candidates: readonly T[],
  options: { topN?: number; signal?: AbortSignal } = {},
): Promise<RerankOutcome<T>> {
  const unchanged = (error: Error | null): RerankOutcome<T> => ({
    items: [...candidates],
    scores: null,
    dropped: 0,
    error,
  });
  if (reranker === null || candidates.length < 2 || query.trim() === '') {
    return unchanged(null);
  }
  const topN = options.topN ?? RERANK_TOP_N;
  if (!Number.isInteger(topN) || topN < 1) {
    throw new RangeError(`topN must be a positive integer, got ${String(topN)}`);
  }
  let scores: readonly number[];
  try {
    scores = await reranker.score(query, candidates.map(rerankDocument), {
      signal: options.signal,
    });
  } catch (caught) {
    return unchanged(ensureError(caught));
  }
  if (scores.length !== candidates.length || !scores.every((score) => Number.isFinite(score))) {
    return unchanged(
      new Error(
        `${reranker.name} returned ${String(scores.length)} usable scores for ${String(candidates.length)} passages`,
      ),
    );
  }
  const ranked = candidates
    .map((item, index) => ({ item, score: scores[index] ?? 0 }))
    .sort((left, right) => right.score - left.score)
    .slice(0, topN);
  return {
    items: ranked.map((entry) => entry.item),
    scores: ranked.map((entry) => entry.score),
    dropped: candidates.length - ranked.length,
    error: null,
  };
}
