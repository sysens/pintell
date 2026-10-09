import type { DocumentFormat } from '@pintell/contracts';

/**
 * Legacy `HARVEST_MAX_TEXT_CHARS`: well above a bidding document's
 * qualification section, well below a 500-page appendix of drawings.
 */
export const DEFAULT_MAX_TEXT_CHARS = 400_000;

/**
 * Below this a "successful" parse produced nothing worth reading — a cover
 * page, an error page that returned 200, or a scan with no text layer.
 */
export const MIN_USEFUL_CHARS = 200;

/**
 * Span-index limits (legacy `compliance/spans.py`). The cap is on indexing,
 * not on the file: page 300 is still served and readable, it simply carries no
 * highlight. Lines are capped separately because page count and line count come
 * apart badly on documents that are one long table.
 */
export const MAX_SPAN_PAGES = 120;
export const MAX_SPAN_LINES = 12_000;
/** A single character is a bullet, a page number or a table rule — never a distinguishing part of a quote. */
export const MIN_SPAN_CHARS = 2;

/**
 * One line of one PDF page and the rectangle it occupies.
 *
 * Coordinates are PDF points with the origin at the **top left** (pdfplumber's
 * `top`/`bottom` convention, and the browser's), so the one coordinate flip in
 * the system stays in the extractor. Page size travels with every span because
 * the client scales rectangles onto a canvas of whatever width it rendered.
 */
export interface PdfSpan {
  /** `p3_l12`: page 3, line 12 of that page — legible, so a misplaced highlight can be found by eye. */
  readonly spanId: string;
  readonly page: number;
  /** Reading order across the whole document. */
  readonly ordinal: number;
  readonly text: string;
  readonly x0: number;
  readonly top: number;
  readonly x1: number;
  readonly bottom: number;
  readonly pageWidth: number;
  readonly pageHeight: number;
}

interface ExtractionBase {
  /** NUL-free and capped at `maxChars`. */
  readonly text: string;
  readonly pageCount: number | null;
  /**
   * Separates "we cannot read this" from "there is nothing to read" — the
   * difference between a bug and a scan. For PDFs it means at least
   * `MIN_USEFUL_CHARS` of text came out.
   */
  readonly hasTextLayer: boolean;
  /** The text stopped at the cap. */
  readonly truncated: boolean;
}

export interface PdfExtraction extends ExtractionBase {
  readonly format: 'pdf';
  readonly pageCount: number;
  /** Text of each page that was read, page 1 first. */
  readonly pages: readonly string[];
  readonly spans: readonly PdfSpan[];
  /** Span indexing stopped at `MAX_SPAN_PAGES` or `MAX_SPAN_LINES`. */
  readonly spansTruncated: boolean;
  /** Pages that would not parse; each costs only its own text and highlights. */
  readonly failedPages: readonly number[];
}

export interface PlainExtraction extends ExtractionBase {
  readonly format: Exclude<DocumentFormat, 'pdf'>;
}

export type Extraction = PdfExtraction | PlainExtraction;

export type ExtractionFailure = 'encrypted' | 'malformed' | 'too_large';

/**
 * A malformed file is data, not a bug: every outcome is a value the caller
 * records (`no_text` with the reason), never an exception.
 */
export type ExtractionOutcome =
  | { readonly kind: 'ok'; readonly extraction: Extraction }
  | { readonly kind: 'unsupported'; readonly reason: string }
  | {
      readonly kind: 'failed';
      readonly format: DocumentFormat;
      readonly reason: ExtractionFailure;
      readonly detail: string;
    };

export interface ExtractOptions {
  /** The sniffed format, when the caller already has it (the fetcher does). */
  readonly format?: DocumentFormat | null;
  /** Consulted for `text/*` and for a charset; never overrides magic bytes. */
  readonly contentType?: string | null;
  readonly maxChars?: number;
  /**
   * Parse PDFs and legacy Office binaries (DOC, XLS) on a worker thread
   * (`runExtractionThread`). Long-lived processes that read untrusted files
   * turn this on; it needs the compiled package.
   */
  readonly isolate?: boolean;
  /**
   * With `isolate`: the caller is done with `bytes` and hands them to the
   * parsing thread instead of a copy (`IsolationOptions.transfer`); they read
   * as empty afterwards.
   */
  readonly transfer?: boolean;
}
