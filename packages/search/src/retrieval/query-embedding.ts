import {
  type Embedder,
  type EmbeddingFailure,
  EmbeddingUnavailable,
  type EmbedOptions,
} from '@pintell/ai/embeddings';
import { ensureError } from '@pintell/contracts';

/**
 * A question's RETRIEVAL_QUERY vector, or why there is none. Computed once per
 * question by the caller: the answer cache looks itself up with it and, on a
 * miss, retrieval searches with the same vector — embedding twice would double
 * the one cost a cache miss cannot avoid.
 */
export type QueryEmbedding =
  | { readonly ok: true; readonly vector: readonly number[] }
  | { readonly ok: false; readonly failure: EmbeddingFailure; readonly error: Error | null };

/**
 * Embeds a query, turning the embedder's declared failure into data so search
 * can degrade to lexical mode and say why. Only `EmbeddingUnavailable` is
 * converted; anything else is a programmer error and propagates.
 *
 * It must be `embedQuery`, never `embedDocuments`: a passage-task vector
 * searches with the wrong task type and returns quietly worse results.
 */
export async function embedQuery(
  embedder: Embedder | null,
  text: string,
  options?: EmbedOptions,
): Promise<QueryEmbedding> {
  if (embedder === null) {
    return { ok: false, failure: 'not_configured', error: null };
  }
  try {
    return { ok: true, vector: await embedder.embedQuery(text, options) };
  } catch (caught) {
    const failure = ensureError(caught);
    if (failure instanceof EmbeddingUnavailable) {
      return { ok: false, failure: failure.reason, error: failure };
    }
    throw failure;
  }
}

/** The vector, when there is one. */
export function vectorOf(embedding: QueryEmbedding | null): readonly number[] | null {
  return embedding?.ok === true ? embedding.vector : null;
}
