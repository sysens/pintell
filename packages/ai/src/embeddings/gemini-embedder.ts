import { ApiError, type EmbedContentParameters, type EmbedContentResponse } from '@google/genai';
import { ensureError } from '@pintell/contracts';

import { batched, type Embedder, type EmbedOptions, EmbeddingUnavailable } from './embedder.js';
import { realSleep, type Sleep, TextRateLimiter } from './rate-limiter.js';

export const GEMINI_EMBEDDING_MODEL = 'gemini-embedding-001';
/** The pgvector column width (`vector(768)`); model and width are one setting. */
export const EMBEDDING_DIMENSIONS = 768;

export const EMBEDDING_TASKS = {
  document: 'RETRIEVAL_DOCUMENT',
  query: 'RETRIEVAL_QUERY',
} as const;
type EmbeddingTask = (typeof EMBEDDING_TASKS)[keyof typeof EMBEDDING_TASKS];

/** The part of `@google/genai` used here; `new GoogleGenAI({ apiKey }).models` satisfies it. */
export interface GeminiEmbedClient {
  embedContent(params: EmbedContentParameters): Promise<EmbedContentResponse>;
}

export interface GeminiEmbedderOptions {
  model: string;
  dimensions: number;
  /** Texts per request; the API caps a batch at 100. */
  batchSize: number;
  /** Characters per text; longer input is cut here so the truncation is visible in one place. */
  maxChars: number;
  maxRetries: number;
  backoffBaseMs: number;
  /** Texts per minute this process will not exceed; 0 leaves it unpaced. */
  textsPerMinute: number;
  /** Requests in flight. On a paced quota it buys nothing: all batches queue on one budget. */
  concurrency: number;
  /**
   * L2-normalise every vector. The model returns unit vectors only at its full
   * 3,072 dimensions; truncated outputs must be normalised for inner-product
   * search, and cosine ranking is unaffected.
   */
  normalize: boolean;
}

export const GEMINI_EMBEDDER_DEFAULTS: GeminiEmbedderOptions = {
  model: GEMINI_EMBEDDING_MODEL,
  dimensions: EMBEDDING_DIMENSIONS,
  batchSize: 100,
  maxChars: 8_000,
  maxRetries: 5,
  backoffBaseMs: 1_500,
  textsPerMinute: 0,
  concurrency: 1,
  normalize: true,
};

export interface EmbedderDependencies {
  now?: () => number;
  sleep?: Sleep;
  /** In [0, 1), for backoff jitter. */
  random?: () => number;
}

/** HTTP statuses worth another attempt; anything else (a bad key, a bad request) fails at once. */
const TRANSIENT_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

/**
 * Batched Gemini embeddings with a strict contract: exactly one vector of the
 * configured width per text, in the order given, or `EmbeddingUnavailable`.
 * Nothing in a response identifies which text a vector belongs to, so a batch
 * that came back short would silently attach every later payload to the wrong
 * passage — a wrong vector is still a vector of the right width.
 */
export class GeminiEmbedder implements Embedder {
  readonly model: string;
  readonly dimensions: number;
  private readonly options: GeminiEmbedderOptions;
  private readonly limiter: TextRateLimiter;
  private readonly sleep: Sleep;
  private readonly random: () => number;

  constructor(
    private readonly client: GeminiEmbedClient | null,
    options: Partial<GeminiEmbedderOptions> = {},
    dependencies: EmbedderDependencies = {},
  ) {
    this.options = { ...GEMINI_EMBEDDER_DEFAULTS, ...options };
    this.model = this.options.model;
    this.dimensions = this.options.dimensions;
    this.sleep = dependencies.sleep ?? realSleep;
    this.random = dependencies.random ?? Math.random;
    this.limiter = new TextRateLimiter(
      this.options.textsPerMinute,
      dependencies.now ?? (() => performance.now()),
      this.sleep,
    );
  }

  embedDocuments(texts: readonly string[], options: EmbedOptions = {}): Promise<number[][]> {
    return this.embedAll(texts, EMBEDDING_TASKS.document, options.signal);
  }

  async embedQuery(text: string, options: EmbedOptions = {}): Promise<number[]> {
    const [vector] = await this.embedAll([text], EMBEDDING_TASKS.query, options.signal);
    if (vector === undefined) {
      throw new EmbeddingUnavailable('shape_mismatch', 'No vector came back for the query.');
    }
    return vector;
  }

  private async embedAll(
    texts: readonly string[],
    task: EmbeddingTask,
    signal: AbortSignal | undefined,
  ): Promise<number[][]> {
    const client = this.client;
    if (client === null) {
      throw new EmbeddingUnavailable(
        'not_configured',
        'Embeddings are not configured (no Gemini API key).',
      );
    }
    if (texts.length === 0) {
      return [];
    }
    const batches = batched(
      texts.map((text) => this.prepare(text)),
      this.options.batchSize,
    );
    const results: number[][][] = [];
    const run: { next: number; failure: Error | null } = { next: 0, failure: null };
    // Reassembled by batch index, never by completion order. After a failure
    // no lane starts another batch: the run is lost and further calls spend quota.
    const worker = async (): Promise<void> => {
      while (run.failure === null && run.next < batches.length) {
        const index = run.next;
        run.next += 1;
        try {
          results[index] = await this.embedBatch(client, batches[index] ?? [], task, signal);
        } catch (error) {
          run.failure = ensureError(error);
        }
      }
    };
    const lanes = Math.max(1, Math.min(this.options.concurrency, batches.length));
    await Promise.all(Array.from({ length: lanes }, worker));
    if (run.failure !== null) {
      throw run.failure;
    }
    const vectors = results.flat();
    if (vectors.length !== texts.length) {
      throw new EmbeddingUnavailable(
        'shape_mismatch',
        `Asked for ${String(texts.length)} embeddings and received ${String(vectors.length)}.`,
      );
    }
    return vectors;
  }

  /** Bounded and never empty: an empty string would be rejected and would shift every later vector. */
  private prepare(text: string): string {
    const cleaned = text.trim();
    return cleaned === '' ? ' ' : cleaned.slice(0, this.options.maxChars);
  }

  private async embedBatch(
    client: GeminiEmbedClient,
    batch: string[],
    task: EmbeddingTask,
    signal: AbortSignal | undefined,
  ): Promise<number[][]> {
    for (let attempt = 0; ; attempt += 1) {
      await this.waitOrAbort(() => this.limiter.acquire(batch.length, signal));
      let response: EmbedContentResponse;
      try {
        response = await client.embedContent({
          model: this.model,
          contents: batch,
          config: {
            taskType: task,
            outputDimensionality: this.dimensions,
            ...(signal === undefined ? {} : { abortSignal: signal }),
          },
        });
      } catch (caught) {
        const error = ensureError(caught);
        if (signal?.aborted === true || error.name === 'AbortError') {
          throw new EmbeddingUnavailable('aborted', 'The embedding request was cancelled.', {
            cause: error,
          });
        }
        if (!isTransient(error) || attempt >= this.options.maxRetries) {
          throw new EmbeddingUnavailable(
            'failed',
            `Embedding failed after ${String(attempt + 1)} attempt(s): ${error.message}`,
            { cause: error },
          );
        }
        // Jittered: a rate-limited minute retried in lockstep is rate-limited again.
        const backoff = this.options.backoffBaseMs * 2 ** attempt + this.random() * 500;
        await this.waitOrAbort(() => this.sleep(backoff, signal));
        continue;
      }
      return this.checked(response, batch.length);
    }
  }

  private async waitOrAbort(wait: () => Promise<void>): Promise<void> {
    try {
      await wait();
    } catch (caught) {
      throw new EmbeddingUnavailable('aborted', 'The embedding request was cancelled.', {
        cause: ensureError(caught),
      });
    }
  }

  private checked(response: EmbedContentResponse, expected: number): number[][] {
    const vectors = (response.embeddings ?? []).map((embedding) => embedding.values ?? []);
    if (vectors.length !== expected) {
      throw new EmbeddingUnavailable(
        'shape_mismatch',
        `A batch of ${String(expected)} returned ${String(vectors.length)} embeddings.`,
      );
    }
    for (const vector of vectors) {
      if (vector.length !== this.dimensions || !vector.every(Number.isFinite)) {
        throw new EmbeddingUnavailable(
          'shape_mismatch',
          `Model ${this.model} returned a ${String(vector.length)}-wide vector; the index is ${String(this.dimensions)} wide.`,
        );
      }
    }
    return this.options.normalize ? vectors.map(normalise) : vectors;
  }
}

function isTransient(error: Error): boolean {
  if (error instanceof ApiError) {
    return TRANSIENT_STATUSES.has(error.status);
  }
  return (
    error.name === 'TimeoutError' ||
    (error instanceof TypeError && error.message.toLowerCase().includes('fetch failed'))
  );
}

function normalise(vector: number[]): number[] {
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return norm === 0 ? vector : vector.map((value) => value / norm);
}
