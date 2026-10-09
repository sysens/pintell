import { ensureError } from '@pintell/contracts';
import {
  type Block,
  blocksFromDocxIsolated,
  blocksFromHtml,
  blocksFromMarkdown,
  type Chunk,
  chunkPdfSpans,
  chunkSentences,
  chunkStructured,
} from '@pintell/documents/chunking';
import { decodeText, type PdfSpan } from '@pintell/documents/extract';
import { canonical } from '@pintell/domain/text';

import type { IndexableDocument } from './index-store.js';

export type ChunkerName = 'pdf_spans' | 'structured' | 'sentences';

export interface ChunkPlan {
  readonly chunks: readonly Chunk[];
  readonly chunker: ChunkerName;
  /** Why a richer chunker was not used, when one was expected; null otherwise. */
  readonly fallback: string | null;
}

export interface ChunkingInput {
  readonly document: IndexableDocument;
  /** `canonical(document text)`: what sentence chunks index and the content hash covers. */
  readonly canonicalText: string;
  readonly spans: () => Promise<readonly PdfSpan[]>;
  /** The stored upload's bytes, or null when the object is gone. */
  readonly bytes: () => Promise<Uint8Array | null>;
}

/**
 * Chunk ids derive from ordinals, and the index removes stale rows as
 * "ordinal ≥ n", so ordinals must run 0..n-1 with no blank passage between.
 */
export function compact(chunks: readonly Chunk[]): Chunk[] {
  return chunks
    .filter((chunk) => chunk.text.trim() !== '')
    .map((chunk, ordinal) => (chunk.ordinal === ordinal ? chunk : { ...chunk, ordinal }));
}

async function requireBytes(input: ChunkingInput): Promise<Uint8Array> {
  const bytes = await input.bytes();
  if (bytes === null) {
    throw new Error('the stored object is missing');
  }
  return bytes;
}

/**
 * Heap ceiling of the thread that reads a DOCX upload's structure. worker-ai
 * runs a 448 MB heap in a 640 MB container, so the thread gets what is left
 * rather than the 384 MB a harvest parse gets; a file that needs more is cut
 * by sentences over the text the upload pipeline already stored.
 */
export const DOCX_BLOCKS_HEAP_MB = 160;

/** Headings and tables of an upload, from its original bytes where the text lost them. */
async function uploadBlocks(input: ChunkingInput): Promise<Block[]> {
  const { format, text } = input.document;
  switch (format) {
    case 'docx':
      // On its own thread: mammoth inflates the whole zip, and the size check
      // before it trusts what the zip says about itself.
      return blocksFromDocxIsolated(await requireBytes(input), {
        maxHeapMb: DOCX_BLOCKS_HEAP_MB,
        transfer: true,
      });
    case 'html':
      return blocksFromHtml(decodeText(await requireBytes(input)));
    case 'text':
    case 'xlsx':
    case 'doc':
    case 'xls':
    case null:
      return blocksFromMarkdown(text ?? '');
    case 'pdf':
      return [];
  }
}

/**
 * How a document is cut for the index (L-34): a PDF by its line index, so
 * every citation can draw its lines on the page; an organization's upload by
 * its structure (headings, whole tables); everything else by sentences over
 * the canonical text. A richer chunker that cannot run falls back to
 * sentences and says why — the passage is still found, only less precisely
 * placed.
 */
export async function chunkDocument(input: ChunkingInput): Promise<ChunkPlan> {
  const { document } = input;
  let fallback: string | null = null;
  if (document.format === 'pdf') {
    const spans = await input.spans();
    if (spans.length > 0) {
      const chunks = compact(chunkPdfSpans(spans, { text: document.text ?? undefined }));
      return { chunks, chunker: 'pdf_spans', fallback: null };
    }
    fallback = 'no line index (a scan, or past the span cap)';
  } else if (document.origin === 'uploaded') {
    try {
      const structured = chunkStructured(await uploadBlocks(input), { normalise: canonical });
      const chunks = compact(structured.chunks);
      if (chunks.length > 0) {
        return { chunks, chunker: 'structured', fallback: null };
      }
      fallback = 'no structural blocks';
    } catch (caught) {
      fallback = ensureError(caught).message.slice(0, 300);
    }
  }
  return { chunks: compact(chunkSentences(input.canonicalText)), chunker: 'sentences', fallback };
}
