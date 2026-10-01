import type { EmbeddingFailure } from '@pintell/ai/embeddings';
import type { RetrievalDegradedReason, RetrievalMode } from '@pintell/contracts';

import type { ArmName } from './fusion.js';

/** What one arm produced: hits (possibly none), or why it could not run. */
export type ArmOutcome<T> =
  | { readonly status: 'ok'; readonly hits: readonly T[] }
  | {
      readonly status: 'unavailable';
      readonly reason: RetrievalDegradedReason;
      /** The caught error, for the caller's log; null when nothing was thrown (no embedding). */
      readonly error: Error | null;
    };

export interface ModeDecision {
  mode: RetrievalMode;
  /** Arms whose hits go into fusion, dense first. */
  arms: ArmName[];
  /** The first arm (dense, then lexical) that could not run; null when both ran. */
  degradedReason: RetrievalDegradedReason | null;
  /**
   * The cosine floor applies only when the dense arm answers alone. Cosine
   * always returns *something*; without a floor a question the corpus cannot
   * answer comes back with confident-looking passages under a citation badge.
   * Inside fusion no score is read at all, so no floor is either.
   */
  applyDenseThreshold: boolean;
}

/**
 * Which arms answer, and what the response is called.
 *
 * The label says what produced the results, not what was requested: a reader
 * told "hybrid" believes two paths agreed. So an arm that ran and found
 * nothing leaves the label to the other one, and an empty result from two
 * healthy arms is still `hybrid`. When neither arm could run the response is
 * `lexical` — the fallback that was attempted last — with the first reason.
 */
export function decideMode(dense: ArmOutcome<object>, lexical: ArmOutcome<object>): ModeDecision {
  const denseHits = dense.status === 'ok' ? dense.hits.length : 0;
  const lexicalHits = lexical.status === 'ok' ? lexical.hits.length : 0;
  const degradedReason =
    dense.status === 'unavailable'
      ? dense.reason
      : lexical.status === 'unavailable'
        ? lexical.reason
        : null;

  let mode: RetrievalMode;
  if (dense.status === 'ok' && lexical.status === 'ok') {
    mode =
      denseHits > 0 && lexicalHits === 0
        ? 'dense'
        : lexicalHits > 0 && denseHits === 0
          ? 'lexical'
          : 'hybrid';
  } else if (dense.status === 'ok') {
    mode = 'dense';
  } else {
    mode = 'lexical';
  }

  const arms: ArmName[] = [];
  if (denseHits > 0 && mode !== 'lexical') {
    arms.push('dense');
  }
  if (lexicalHits > 0 && mode !== 'dense') {
    arms.push('lexical');
  }
  return { mode, arms, degradedReason, applyDenseThreshold: mode === 'dense' };
}

/** A missing key is a deployment state; anything else is a failed request. */
export function embeddingDegradedReason(failure: EmbeddingFailure): RetrievalDegradedReason {
  return failure === 'not_configured' ? 'embeddings_unavailable' : 'embeddings_failed';
}
