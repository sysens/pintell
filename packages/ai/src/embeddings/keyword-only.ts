import { type Embedder, EmbeddingUnavailable } from './embedder.js';
import { EMBEDDING_DIMENSIONS } from './gemini-embedder.js';

/** The model recorded for a source indexed without vectors: keyword search finds it, meaning search does not. */
export const KEYWORD_ONLY_MODEL = 'keyword-only';

function keyless(): Promise<never> {
  return Promise.reject(
    new EmbeddingUnavailable(
      'not_configured',
      'No embedding key; passages are indexed for keyword search only.',
    ),
  );
}

/**
 * The worker's embedder when no embedding key is set. The indexer still writes
 * every passage, without a vector, so keyword search has something to search;
 * a key added later finds each source recorded under this model, so stale, and
 * embeds it.
 */
export const keywordOnlyEmbedder: Embedder = {
  model: KEYWORD_ONLY_MODEL,
  dimensions: EMBEDDING_DIMENSIONS,
  embedDocuments: keyless,
  embedQuery: keyless,
};
