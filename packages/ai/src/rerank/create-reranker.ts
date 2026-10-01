import { CohereReranker, type RerankFetch } from './cohere-reranker.js';
import type { RerankBackend, Reranker } from './reranker.js';

export interface CreateRerankerInput {
  backend: RerankBackend;
  cohereApiKey?: string | undefined;
  model?: string | undefined;
  timeoutMs?: number | undefined;
  fetch?: RerankFetch;
}

/**
 * The configured reranker, or null for `none`. A chosen backend without its
 * key is a configuration mistake and refuses to build, rather than shipping a
 * deployment that believes it reranks and silently does not.
 */
export function createReranker(input: CreateRerankerInput): Reranker | null {
  switch (input.backend) {
    case 'none':
      return null;
    case 'cohere': {
      const apiKey = input.cohereApiKey?.trim() ?? '';
      if (apiKey === '') {
        throw new RangeError('RERANK_BACKEND=cohere needs COHERE_API_KEY.');
      }
      return new CohereReranker({
        apiKey,
        ...(input.model === undefined ? {} : { model: input.model }),
        ...(input.timeoutMs === undefined ? {} : { timeoutMs: input.timeoutMs }),
        ...(input.fetch === undefined ? {} : { fetch: input.fetch }),
      });
    }
  }
}
