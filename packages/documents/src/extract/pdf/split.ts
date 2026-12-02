import { ensureError } from '@pintell/contracts';
import { PDFDocument } from 'pdf-lib';

/** Consecutive pages of a PDF, as a PDF of their own. */
export interface PdfPart {
  /** The number, in the whole document, of the part's first page (1-based). */
  readonly firstPage: number;
  readonly pageCount: number;
  readonly bytes: Uint8Array;
}

/** A file that will not split is data, like a file that will not parse. */
export type PdfSplitOutcome =
  | { readonly kind: 'ok'; readonly pageCount: number; readonly parts: readonly PdfPart[] }
  | { readonly kind: 'failed'; readonly detail: string };

/**
 * How to cut: into runs of `pagesPerPart` consecutive pages (of the first
 * `firstPages` only, when given), or `pages` alone, each chosen page (1-based)
 * a one-page part of its own.
 */
export type PdfSplitOptions =
  | { readonly pagesPerPart: number; readonly firstPages?: number }
  | { readonly pages: readonly number[] };

/** The pages of each part, as 0-based indices, in document order. */
function partPages(pageCount: number, options: PdfSplitOptions): number[][] {
  if ('pages' in options) {
    const chosen = new Set(
      options.pages.filter((page) => Number.isInteger(page) && page >= 1 && page <= pageCount),
    );
    return [...chosen].sort((a, b) => a - b).map((page) => [page - 1]);
  }
  const pagesPerPart = Math.max(1, Math.floor(options.pagesPerPart));
  const last = Math.min(pageCount, Math.max(1, Math.floor(options.firstPages ?? pageCount)));
  const parts: number[][] = [];
  for (let start = 0; start < last; start += pagesPerPart) {
    const count = Math.min(pagesPerPart, last - start);
    parts.push(Array.from({ length: count }, (_, offset) => start + offset));
  }
  return parts;
}

/**
 * Cuts a PDF into parts, each a complete PDF holding exactly its pages (their
 * images and fonts copied with them). It is what lets a scan be read ten
 * pages at a time, and one page of it be read again: a request then carries,
 * and bills, only the pages it asks about, and the pages of an answer can be
 * counted against the pages that were sent.
 *
 * A document that is one part whole is returned as it is, untouched. An
 * encrypted PDF is refused: its pages cannot be copied without the key.
 */
export async function splitPdf(
  bytes: Uint8Array,
  options: PdfSplitOptions,
): Promise<PdfSplitOutcome> {
  try {
    const source = await PDFDocument.load(bytes, { updateMetadata: false });
    const pageCount = source.getPageCount();
    if (pageCount === 0) {
      return { kind: 'failed', detail: 'the PDF has no pages' };
    }
    const groups = partPages(pageCount, options);
    if (groups.length === 1 && groups[0]?.length === pageCount) {
      return { kind: 'ok', pageCount, parts: [{ firstPage: 1, pageCount, bytes }] };
    }
    const parts: PdfPart[] = [];
    for (const indices of groups) {
      const part = await PDFDocument.create();
      for (const page of await part.copyPages(source, indices)) {
        part.addPage(page);
      }
      parts.push({
        firstPage: (indices[0] ?? 0) + 1,
        pageCount: indices.length,
        bytes: await part.save(),
      });
    }
    return { kind: 'ok', pageCount, parts };
  } catch (error) {
    return { kind: 'failed', detail: ensureError(error).message.slice(0, 500) };
  }
}
