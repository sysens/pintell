import { createGeminiEmbedder, type Embedder } from '@pintell/ai/embeddings';
import type { ChunkIndexer, SimilarAwards } from '@pintell/search';
import { type EnvSource, envInt, geminiEnv, parseEnv } from '@pintell/server-kit';
import { z } from 'zod';

/** `EmbeddingSetup`: the process's one embedder (its rate limiter is shared by every job). */
export const EMBEDDING = Symbol('Embedding');
/** `SourceIndexer`: the write side of the index (`ChunkIndexer`). */
export const CHUNK_INDEXER = Symbol('ChunkIndexer');
/** `NeighbourFinder`: similar-award neighbours (`SimilarAwards`). */
export const SIMILAR_AWARDS = Symbol('SimilarAwards');

/** What the index handlers use of `ChunkIndexer`. */
export type SourceIndexer = Pick<
  ChunkIndexer,
  'decide' | 'indexSource' | 'stampAwardFlags' | 'stampClassification'
>;

/** What the index handlers use of `SimilarAwards`. */
export type NeighbourFinder = Pick<SimilarAwards, 'compute' | 'pendingNotices'>;

export interface EmbeddingSetup {
  readonly embedder: Embedder;
  /**
   * False without GEMINI_API_KEY: every source would fail `not_configured`,
   * so the sweep queues nothing rather than a batch of certain failures.
   */
  readonly configured: boolean;
}

/**
 * Variables only the indexing processors read (README, "Environment").
 * GEMINI_API_KEY is also validated by the worker's own schema; it is read
 * here because the embedder is built inside this module.
 */
export const indexEnvSchema = z.object({
  ...geminiEnv.shape,
  /** Texts per minute this process embeds; 0 leaves it unpaced (legacy RAG_EMBED_TEXTS_PER_MINUTE). */
  EMBEDDING_TEXTS_PER_MINUTE: envInt(0, 1_000_000).default(0),
});

export function embeddingSetup(source?: EnvSource): EmbeddingSetup {
  const env = parseEnv(indexEnvSchema, source);
  return {
    embedder: createGeminiEmbedder({
      apiKey: env.GEMINI_API_KEY,
      options: { textsPerMinute: env.EMBEDDING_TEXTS_PER_MINUTE },
    }),
    configured: env.GEMINI_API_KEY !== undefined,
  };
}
