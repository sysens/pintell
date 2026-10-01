/**
 * Legacy `RAG_CHUNK_CHARS` / `RAG_MIN_CHUNK_CHARS`. The target is not a hard
 * maximum for structure (a table is never split) and below the minimum a
 * passage is a heading, a page number or a table rule — embedding it costs a
 * call and returns noise at the top of results.
 */
export const DEFAULT_CHUNK_CHARS = 900;
export const DEFAULT_MIN_CHUNK_CHARS = 80;

/** The union rectangle of a PDF chunk's lines, in the span coordinate system. */
export interface ChunkBox {
  readonly x0: number;
  readonly top: number;
  readonly x1: number;
  readonly bottom: number;
  readonly pageWidth: number;
  readonly pageHeight: number;
}

/**
 * One indexed passage.
 *
 * A chunk points at a position; it never restates the source. `text` is the
 * passage as it stands in the document text the chunker was given, and
 * `[charStart, charEnd)` selects exactly it — the property every highlight
 * depends on. Offsets are `null` when a passage could not be located (never
 * approximated: a wrong offset draws a box over words the citation does not
 * say). `embedText` is what the embedding model reads, and may carry context
 * that exists nowhere in the document (a heading breadcrumb).
 */
export interface Chunk {
  /** Position within its source, from 0; stable input to `chunkId`. */
  readonly ordinal: number;
  readonly text: string;
  readonly embedText: string;
  readonly charStart: number | null;
  readonly charEnd: number | null;
  /** 1-based page for PDF chunks, `null` otherwise. */
  readonly page: number | null;
  /** Headings above the passage, outermost first; `null` when the source has none. */
  readonly headingPath: readonly string[] | null;
  /** PDF chunks: the spans (lines) the passage covers, so a citation can draw them. */
  readonly spanIds?: readonly string[];
  readonly box?: ChunkBox;
}

export interface ChunkSizeOptions {
  readonly chunkChars?: number;
  readonly minChunkChars?: number;
}

export interface ResolvedSizes {
  readonly chunkChars: number;
  readonly minChunkChars: number;
}

export function resolveSizes(options: ChunkSizeOptions): ResolvedSizes {
  const chunkChars = options.chunkChars ?? DEFAULT_CHUNK_CHARS;
  const minChunkChars = options.minChunkChars ?? DEFAULT_MIN_CHUNK_CHARS;
  if (
    !Number.isInteger(chunkChars) ||
    chunkChars < 1 ||
    !Number.isInteger(minChunkChars) ||
    minChunkChars < 0
  ) {
    throw new RangeError('chunk sizes must be integers, chunkChars ≥ 1 and minChunkChars ≥ 0');
  }
  return { chunkChars, minChunkChars };
}

/**
 * Folds groups smaller than `min` into a neighbour instead of dropping them.
 *
 * The legacy chunker dropped them, which lost real content: a one-sentence
 * bid-validity clause at the end of a notice, or the last line of a page,
 * never reached the index. A small group joins the group before it (or, when
 * it is first, the one after); only a source that is small in its entirety
 * yields nothing. The merged chunk may exceed the target by less than `min`.
 */
export function absorbSmallGroups<T>(
  groups: readonly (readonly T[])[],
  size: (group: readonly T[]) => number,
  min: number,
): T[][] {
  const result: T[][] = [];
  let pending: T[] = [];
  for (const group of groups) {
    const candidate = [...pending, ...group];
    if (size(candidate) < min) {
      pending = candidate;
      continue;
    }
    result.push(candidate);
    pending = [];
  }
  const last = result.at(-1);
  if (pending.length > 0 && last !== undefined) {
    last.push(...pending);
  }
  return result;
}
