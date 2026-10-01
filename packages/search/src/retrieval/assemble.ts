import { selectPassages } from '@pintell/ai/chat';

import { type Fused, type RankedRun, reciprocalRankFusion } from './fusion.js';
import { type ArmHit, type HitRow, tenderOpenOf } from './hit-row.js';
import { type ArmOutcome, decideMode, type ModeDecision } from './mode.js';

/**
 * Cosine similarity below which a dense hit is not shown when the dense arm
 * answers alone (legacy `RAG_SCORE_THRESHOLD`). Measured on the deployed
 * archive, all 200 nearest neighbours of every test question scored above it,
 * so it removes nonsense rather than thinning real answers.
 */
export const SCORE_THRESHOLD = 0.5;

export type MatchSource = 'dense' | 'lexical' | 'reference';

export interface AssembledHit {
  row: HitRow;
  /** Read by `selectPassages` for the per-notice cap. */
  noticeId: string | null;
  /** Read by `selectPassages` for near-duplicate detection. */
  content: string;
  score: number;
  similarity: number | null;
  ranks: { dense: number | null; lexical: number | null };
  matchedBy: MatchSource[];
  tenderOpen: boolean | null;
}

export interface AssembleInput {
  dense: ArmOutcome<ArmHit>;
  lexical: ArmOutcome<ArmHit>;
  limit: number;
  /** Candidates offered to selection per result kept (ai `SELECTION_OVERFETCH`). */
  overfetch: number;
  /** Scoped to one tender: the per-notice cap would cap the answer itself. */
  scopedToNotice: boolean;
  preferOpen: boolean;
  now: Date;
  rrfK?: number;
  scoreThreshold?: number;
}

export interface Assembled {
  hits: AssembledHit[];
  decision: ModeDecision;
}

function toAssembled(
  fused: Fused<ArmHit>,
  referenceIds: ReadonlySet<string>,
  now: Date,
): AssembledHit {
  const { row, similarity } = fused.item;
  const matchedBy: MatchSource[] = [];
  if (fused.ranks.dense !== undefined) {
    matchedBy.push('dense');
  }
  if (fused.ranks.lexical !== undefined) {
    matchedBy.push(referenceIds.has(row.id) ? 'reference' : 'lexical');
  }
  return {
    row,
    noticeId: row.noticeId,
    content: row.text,
    score: fused.score,
    similarity,
    ranks: { dense: fused.ranks.dense ?? null, lexical: fused.ranks.lexical ?? null },
    matchedBy,
    tenderOpen: tenderOpenOf(row, now),
  };
}

/**
 * Open tenders first, every hit keeping its relevance order inside its group.
 * This orders and labels; it never discards. "What turnover do IT tenders
 * require?" is a question about a pattern, and the pattern lives in the
 * archive — dropping closed tenders once left one open notice that said
 * nothing, and a truthful reply that helped nobody (legacy `active_only`).
 */
export function openFirst(hits: readonly AssembledHit[]): AssembledHit[] {
  return [
    ...hits.filter((hit) => hit.tenderOpen === true),
    ...hits.filter((hit) => hit.tenderOpen !== true),
  ];
}

/**
 * From two arm outcomes to the passages a caller receives: mode, the dense
 * floor when it answers alone, fusion over ranks, open-first ordering when
 * asked, then the ai package's selection (copied template paragraphs dropped,
 * one notice capped) over `limit × overfetch` candidates.
 */
export function assemble(input: AssembleInput): Assembled {
  if (!Number.isInteger(input.limit) || input.limit < 1) {
    throw new RangeError(`limit must be a positive integer, got ${String(input.limit)}`);
  }
  if (!Number.isInteger(input.overfetch) || input.overfetch < 1) {
    throw new RangeError(`overfetch must be a positive integer, got ${String(input.overfetch)}`);
  }
  const decision = decideMode(input.dense, input.lexical);
  const threshold = input.scoreThreshold ?? SCORE_THRESHOLD;
  const runs: RankedRun<ArmHit>[] = [];
  if (decision.arms.includes('dense') && input.dense.status === 'ok') {
    const hits = decision.applyDenseThreshold
      ? input.dense.hits.filter((hit) => (hit.similarity ?? 0) >= threshold)
      : input.dense.hits;
    runs.push({ arm: 'dense', items: hits });
  }
  const referenceIds = new Set<string>();
  if (decision.arms.includes('lexical') && input.lexical.status === 'ok') {
    for (const hit of input.lexical.hits) {
      if (hit.viaReference) {
        referenceIds.add(hit.row.id);
      }
    }
    runs.push({ arm: 'lexical', items: input.lexical.hits });
  }

  const fused = reciprocalRankFusion(runs, { key: (hit) => hit.row.id, k: input.rrfK });
  const ranked = fused.map((item) => toAssembled(item, referenceIds, input.now));
  const ordered = input.preferOpen ? openFirst(ranked) : ranked;
  const offered = ordered.slice(0, input.limit * input.overfetch);
  const hits = selectPassages(offered, {
    limit: input.limit,
    scopedToNotice: input.scopedToNotice,
  });
  return { hits, decision };
}
