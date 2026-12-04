import {
  type AiCallSink,
  type ClaudeClient,
  createConfiguredClaudeClient,
  withCallRecorder,
} from '@pintell/ai';
import { searchTerms } from '@pintell/ai/chat';
import { createGeminiEmbedder, type Embedder } from '@pintell/ai/embeddings';
import { createReranker, type Reranker } from '@pintell/ai/rerank';

import { AppError } from '../../common/errors/app-error.js';
import type { ModelConfig } from './model-config.js';

/** English keyword queries for a question that has no embedding (`searchTerms`). */
export type SearchTermsFn = (question: string, signal?: AbortSignal) => Promise<string[]>;

/**
 * The model clients of the API's interactive paths. Built once at boot; a
 * deployment without a key has no Claude client (letters answer 503
 * `feature_disabled`, the chat returns its passages unwritten), an embedder
 * that reports `not_configured`, so search runs lexical-only and says so, and
 * no reranker unless one was chosen. With a Claude client and no embedding,
 * `searchTerms` words each question as the English keyword index would.
 */
export class ModelRuntime {
  constructor(
    readonly config: ModelConfig,
    readonly claude: ClaudeClient | null,
    readonly embedder: Embedder | null,
    readonly reranker: Reranker | null = null,
    readonly searchTerms: SearchTermsFn | null = null,
  ) {}

  /** `calls`: where every model call is logged (ai_calls), when the deployment keeps the log. */
  static fromConfig(config: ModelConfig, calls: AiCallSink | null = null): ModelRuntime {
    const client = createConfiguredClaudeClient({
      anthropicApiKey: config.anthropicApiKey,
      timeoutMs: config.timeoutMs,
      // A reader is waiting: one retry, then the failure is reported in-band.
      maxRetries: 1,
    });
    const claude = client === null || calls === null ? client : withCallRecorder(client, calls);
    // Interactive: one quick retry instead of the indexer's patient backoff.
    const embedder = createGeminiEmbedder({
      apiKey: config.geminiApiKey,
      options: { maxRetries: 1, backoffBaseMs: 300 },
    });
    const reranker = createReranker({
      backend: config.rerank.backend,
      cohereApiKey: config.rerank.cohereApiKey,
      model: config.rerank.model,
      timeoutMs: config.rerank.timeoutMs,
    });
    const terms: SearchTermsFn | null =
      claude === null
        ? null
        : (question, signal) =>
            searchTerms(claude, question, signal === undefined ? {} : { signal });
    return new ModelRuntime(config, claude, embedder, reranker, terms);
  }

  /** The Claude client, or 503 `feature_disabled` before any quota is held. */
  requireClaude(): ClaudeClient {
    if (this.claude === null) {
      throw new AppError('feature_disabled', 503, 'Answers are not available on this deployment.');
    }
    return this.claude;
  }
}
