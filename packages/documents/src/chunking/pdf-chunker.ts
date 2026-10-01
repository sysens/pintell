import type { PdfSpan } from '../extract/types.js';
import {
  absorbSmallGroups,
  type Chunk,
  type ChunkBox,
  type ChunkSizeOptions,
  resolveSizes,
} from './types.js';

export interface PdfChunkOptions extends ChunkSizeOptions {
  /**
   * The document text the spans were extracted with (`PdfExtraction.text`).
   * When given, chunks carry offsets into it; without it they carry only
   * their page, spans and rectangle.
   */
  readonly text?: string;
}

function byPage(spans: readonly PdfSpan[]): PdfSpan[][] {
  const pages: PdfSpan[][] = [];
  for (const span of spans) {
    const current = pages.at(-1);
    if (current?.[0]?.page === span.page) {
      current.push(span);
    } else {
      pages.push([span]);
    }
  }
  return pages;
}

function packLines(lines: readonly PdfSpan[], chunkChars: number): PdfSpan[][] {
  const groups: PdfSpan[][] = [];
  let batch: PdfSpan[] = [];
  let size = 0;
  for (const line of lines) {
    if (batch.length > 0 && size + line.text.length > chunkChars) {
      groups.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(line);
    size += line.text.length + 1;
  }
  if (batch.length > 0) {
    groups.push(batch);
  }
  return groups;
}

const joinedLength = (lines: readonly PdfSpan[]): number =>
  lines.reduce((total, line) => total + line.text.length + 1, -1);

/** Finds each line in order after `cursor`; the range from the first to the last, or `null`. */
function locate(
  text: string,
  lines: readonly PdfSpan[],
  cursor: number,
): { start: number; end: number } | null {
  let start = -1;
  let position = cursor;
  for (const line of lines) {
    const found = text.indexOf(line.text, position);
    if (found < 0) {
      return null;
    }
    start = start < 0 ? found : start;
    position = found + line.text.length;
  }
  return start < 0 ? null : { start, end: position };
}

function unionBox(lines: readonly PdfSpan[], head: PdfSpan): ChunkBox {
  return {
    x0: Math.min(...lines.map((line) => line.x0)),
    top: Math.min(...lines.map((line) => line.top)),
    x1: Math.max(...lines.map((line) => line.x1)),
    bottom: Math.max(...lines.map((line) => line.bottom)),
    pageWidth: head.pageWidth,
    pageHeight: head.pageHeight,
  };
}

/**
 * PDF chunks built from the span index, so every citation can draw its lines.
 *
 * A chunk never straddles a page — a rectangle has one page number — and
 * lines are packed whole up to `chunkChars`. The box is the union of the
 * lines' rectangles, which for a left-aligned paragraph is the paragraph's
 * own box; `spanIds` lets a viewer draw line-exact highlights instead.
 */
export function chunkPdfSpans(spans: readonly PdfSpan[], options: PdfChunkOptions = {}): Chunk[] {
  const { chunkChars, minChunkChars } = resolveSizes(options);
  const chunks: Chunk[] = [];
  let cursor = 0;
  for (const page of byPage(spans)) {
    for (const group of absorbSmallGroups(
      packLines(page, chunkChars),
      joinedLength,
      minChunkChars,
    )) {
      const head = group[0];
      if (head === undefined) {
        continue;
      }
      const range = options.text === undefined ? null : locate(options.text, group, cursor);
      if (range !== null) {
        cursor = range.end;
      }
      const text =
        range === null || options.text === undefined
          ? group.map((line) => line.text).join('\n')
          : options.text.slice(range.start, range.end);
      chunks.push({
        ordinal: chunks.length,
        text,
        embedText: group.map((line) => line.text).join(' '),
        charStart: range?.start ?? null,
        charEnd: range?.end ?? null,
        page: head.page,
        headingPath: null,
        spanIds: group.map((line) => line.spanId),
        box: unionBox(group, head),
      });
    }
  }
  return chunks;
}
