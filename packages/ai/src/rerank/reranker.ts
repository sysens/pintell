/**
 * A second, sharper read of retrieval's candidates (legacy D59, parity L-41):
 * a cross-encoder scores question and passage together. Behind an interface
 * so retrieval (`@pintell/search`) does not depend on any one provider.
 */
export interface Reranker {
  /** For logs and the answer's provenance, e.g. `cohere:rerank-v3.5`. */
  readonly name: string;
  /** One relevance score per document, in the order given. */
  score(
    query: string,
    documents: readonly string[],
    options?: { signal?: AbortSignal },
  ): Promise<readonly number[]>;
}

/**
 * Backends a deployment can choose. `none` ships: a rerank model is a decision
 * about cost and a third party. The legacy `local` backend was a
 * cross-encoder loaded into the Django process (torch, ~2 GB of image); a
 * Node service has no in-process equivalent, so it is not offered here.
 */
export const RERANK_BACKENDS = ['none', 'cohere'] as const;
export type RerankBackend = (typeof RERANK_BACKENDS)[number];

export const RERANK_FAILURES = ['timeout', 'aborted', 'unreachable', 'refused', 'invalid'] as const;
export type RerankFailure = (typeof RERANK_FAILURES)[number];

/**
 * The backend could not score this batch. Thrown in one declared shape so the
 * caller's seam can keep retrieval order and log why, whatever went wrong.
 */
export class RerankUnavailable extends Error {
  override readonly name = 'RerankUnavailable';

  constructor(
    readonly reason: RerankFailure,
    message: string,
  ) {
    super(message);
  }
}
