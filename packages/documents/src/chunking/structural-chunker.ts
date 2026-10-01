import { type Block, breadcrumb, renderBlocks } from './blocks.js';
import { type Chunk, type ChunkSizeOptions, resolveSizes } from './types.js';

/**
 * Consecutive blocks packed into chunks that respect the structure. In order
 * of precedence:
 *
 * - a heading starts a new chunk, and goes *with* what follows it;
 * - a table or a code block is its own chunk, whatever the budget says — a row
 *   cut away from its header row is a line of numbers with nothing saying what
 *   they are, worse than dropped because it still retrieves;
 * - everything else packs up to `chunkChars`.
 */
export function groupBlocks(blocks: readonly Block[], chunkChars: number): Block[][] {
  const groups: Block[][] = [];
  let batch: Block[] = [];
  let size = 0;
  for (const entry of blocks) {
    const atomic = entry.kind !== 'text';
    if (batch.length > 0 && (atomic || entry.level > 0 || size + entry.text.length > chunkChars)) {
      groups.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(entry);
    size += entry.text.length;
    if (atomic) {
      groups.push(batch);
      batch = [];
      size = 0;
    }
  }
  if (batch.length > 0) {
    groups.push(batch);
  }
  return groups;
}

/**
 * A chunk's embedded text: its breadcrumb, then its blocks.
 *
 * The breadcrumb is baked into the text because it has to reach the
 * embedding: a passage that says only "the average of the last three years"
 * needs "Financial Capacity" next to it to be found. It is printed once per
 * chunk, and a chunk that opens with its own heading does not print it twice.
 */
export function embedTextOf(batch: readonly Block[]): string {
  const [first] = batch;
  if (first === undefined) {
    return '';
  }
  const body = renderBlocks(batch);
  const head = breadcrumb(first.headingPath);
  if (head === '') {
    return body;
  }
  const opening = first.text.trim();
  if (first.level > 0 && head.endsWith(opening)) {
    return `${head}\n${body.slice(opening.length).trimStart()}`.trim();
  }
  return `${head}\n${body}`;
}

export interface StructuralChunkOptions extends ChunkSizeOptions {
  /**
   * The canonicaliser the served text goes through (the grounding
   * canonicaliser, typically). Applied to the whole rendering and to each
   * chunk body, so offsets index the string the viewer will be given.
   * Identity by default.
   */
  readonly normalise?: (text: string) => string;
}

export interface StructuredChunks {
  /** The document text the chunk offsets index. Store and serve exactly this. */
  readonly text: string;
  readonly chunks: readonly Chunk[];
}

/**
 * Structural chunks for vendor uploads (Markdown, HTML, DOCX-derived blocks).
 *
 * Offsets point at the chunk's *body*: the breadcrumb in `embedText` exists
 * nowhere in the document, so it cannot be part of the range a highlight
 * covers. Bodies are located by scanning forward through `text`; a body that
 * cannot be found (the normaliser folded something inside it) keeps `null`
 * offsets — findable and readable, never pointing at the wrong words.
 *
 * A chunk whose embedded text is under `minChunkChars` is skipped; the
 * minimum is applied here rather than in grouping, so a one-line section
 * still starts its own chunk and the headings of later chunks stay right.
 */
export function chunkStructured(
  blocks: readonly Block[],
  options: StructuralChunkOptions = {},
): StructuredChunks {
  const { chunkChars, minChunkChars } = resolveSizes(options);
  const normalise = options.normalise ?? ((value: string): string => value);
  const text = normalise(renderBlocks(blocks));

  const chunks: Chunk[] = [];
  let cursor = 0;
  for (const batch of groupBlocks(blocks, chunkChars)) {
    const embedText = embedTextOf(batch);
    if (embedText.length < minChunkChars) {
      continue;
    }
    const body = normalise(renderBlocks(batch));
    const start = body === '' ? -1 : text.indexOf(body, cursor);
    const located = start >= 0;
    if (located) {
      cursor = start + body.length;
    }
    const path = (batch[0]?.headingPath ?? []).filter((part) => part !== '');
    chunks.push({
      ordinal: chunks.length,
      text: body,
      embedText,
      charStart: located ? start : null,
      charEnd: located ? start + body.length : null,
      page: null,
      headingPath: path.length > 0 ? path : null,
    });
  }
  return { text, chunks };
}
