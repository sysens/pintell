/**
 * Text to vectors, behind an interface so retrieval (`@pintell/search`) does
 * not depend on any one provider — swapping in a local model is then a
 * configuration change, not a rewrite.
 *
 * Documents and queries are separate methods on purpose: asymmetric retrieval
 * places passages and questions differently, and embedding a question as a
 * document costs recall silently — the search still returns results, they are
 * just worse, and nothing ever raises.
 */
export interface Embedder {
  readonly model: string;
  readonly dimensions: number;
  /** One vector per text, in the order given — the caller zips them against its chunks. */
  embedDocuments(texts: readonly string[], options?: EmbedOptions): Promise<number[][]>;
  embedQuery(text: string, options?: EmbedOptions): Promise<number[]>;
}

export interface EmbedOptions {
  signal?: AbortSignal;
}

export const EMBEDDING_FAILURES = [
  'not_configured',
  'shape_mismatch',
  'failed',
  'aborted',
] as const;
export type EmbeddingFailure = (typeof EMBEDDING_FAILURES)[number];

/**
 * No usable embedding, for a reason worth telling apart: a deployment with no
 * key, a provider that broke the positional contract, a request that failed
 * for good. Thrown rather than returning empty vectors, so a missing key is
 * distinguishable from a source with no text. Every caller catches it: the
 * indexer reports and stops, search falls back to lexical mode and says so.
 */
export class EmbeddingUnavailable extends Error {
  readonly reason: EmbeddingFailure;

  constructor(reason: EmbeddingFailure, message: string, options?: { cause?: Error }) {
    super(message, options);
    this.name = 'EmbeddingUnavailable';
    this.reason = reason;
  }
}

/** Slices a list into request-sized batches, in order. */
export function batched<T>(items: readonly T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) {
    throw new RangeError(`Batch size must be a positive integer, got ${String(size)}`);
  }
  const batches: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    batches.push(items.slice(start, start + size));
  }
  return batches;
}
