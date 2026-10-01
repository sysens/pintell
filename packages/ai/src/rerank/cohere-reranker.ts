import { ensureError } from '@pintell/contracts';
import { z } from 'zod';

import { type Reranker, RerankUnavailable } from './reranker.js';

export const COHERE_RERANK_ENDPOINT = 'https://api.cohere.com/v2/rerank';
export const DEFAULT_COHERE_RERANK_MODEL = 'rerank-v3.5';
/**
 * A reader is waiting on the answer the rerank feeds, and a timed-out rerank
 * only costs the order retrieval already had, so the wait is short.
 */
export const DEFAULT_RERANK_TIMEOUT_MS = 5_000;

export type RerankFetch = (url: string, init: RequestInit) => Promise<Response>;

export interface CohereRerankerOptions {
  apiKey: string;
  model?: string;
  timeoutMs?: number;
  endpoint?: string;
  /** Injected in tests; the global `fetch` otherwise. */
  fetch?: RerankFetch;
}

const rerankReplySchema = z.object({
  results: z.array(
    z.object({ index: z.number().int().nonnegative(), relevance_score: z.number() }),
  ),
});

const errorReplySchema = z.object({ message: z.string() });

/**
 * Cohere's rerank endpoint (legacy `_score_cohere`). One call per question,
 * every candidate scored (`top_n` = all): how many to keep is the caller's
 * decision, not a request parameter. The question and passages of published
 * notices cross the wire — the same material already sent for embeddings.
 */
export class CohereReranker implements Reranker {
  readonly name: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly endpoint: string;
  private readonly fetch: RerankFetch;

  constructor(options: CohereRerankerOptions) {
    this.apiKey = options.apiKey.trim();
    if (this.apiKey === '') {
      throw new RangeError('The Cohere reranker needs an API key.');
    }
    this.model = options.model ?? DEFAULT_COHERE_RERANK_MODEL;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_RERANK_TIMEOUT_MS;
    this.endpoint = options.endpoint ?? COHERE_RERANK_ENDPOINT;
    this.fetch = options.fetch ?? ((url, init) => fetch(url, init));
    this.name = `cohere:${this.model}`;
  }

  /**
   * Scores reassembled by the index each result names: the API returns them
   * ranked, so reading them positionally would silently invert the order it
   * just computed. A reply that misses a document is refused, never padded.
   */
  async score(
    query: string,
    documents: readonly string[],
    options: { signal?: AbortSignal } = {},
  ): Promise<readonly number[]> {
    if (documents.length === 0) {
      return [];
    }
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const signal =
      options.signal === undefined ? timeout : AbortSignal.any([options.signal, timeout]);
    let response: Response;
    try {
      response = await this.fetch(this.endpoint, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          query,
          documents,
          top_n: documents.length,
        }),
        signal,
      });
    } catch (caught) {
      const failure = ensureError(caught);
      if (options.signal?.aborted === true) {
        throw new RerankUnavailable('aborted', 'The rerank was cancelled.');
      }
      if (timeout.aborted) {
        throw new RerankUnavailable(
          'timeout',
          `Cohere did not answer in ${String(this.timeoutMs)} ms.`,
        );
      }
      throw new RerankUnavailable('unreachable', `Cohere could not be reached: ${failure.message}`);
    }
    if (!response.ok) {
      const detail = errorReplySchema.safeParse(await response.json().catch(() => null));
      throw new RerankUnavailable(
        'refused',
        `Cohere refused the rerank: ${String(response.status)} ${detail.success ? detail.data.message.slice(0, 200) : 'no message'}`,
      );
    }
    const reply = rerankReplySchema.safeParse(await response.json().catch(() => null));
    if (!reply.success) {
      throw new RerankUnavailable('invalid', 'Cohere answered in an unexpected shape.');
    }
    const scores = new Array<number | null>(documents.length).fill(null);
    for (const result of reply.data.results) {
      if (result.index < scores.length) {
        scores[result.index] = result.relevance_score;
      }
    }
    const complete = scores.filter((value): value is number => value !== null);
    if (complete.length !== documents.length) {
      throw new RerankUnavailable(
        'invalid',
        `Cohere scored ${String(complete.length)} of ${String(documents.length)} passages.`,
      );
    }
    return complete;
  }
}
