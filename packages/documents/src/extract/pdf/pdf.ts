import { ensureError } from '@pintell/contracts';
import type * as PdfJs from 'pdfjs-dist/legacy/build/pdf.mjs';

import { hasUsefulText, TextCollector } from '../text-cap.js';
import {
  type ExtractionOutcome,
  MAX_SPAN_LINES,
  MAX_SPAN_PAGES,
  MIN_SPAN_CHARS,
  type PdfExtraction,
  type PdfSpan,
} from '../types.js';
import { groupLines, type PageLine, placeRun, type PlacedRun } from './lines.js';
import { descentOf, readTextRun, toMatrix } from './text-items.js';

interface PageLayout {
  readonly lines: readonly PageLine[];
  readonly width: number;
  readonly height: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

async function readPage(pdf: PdfJs.PDFDocumentProxy, pageNumber: number): Promise<PageLayout> {
  const page = await pdf.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale: 1 });
    const matrix = toMatrix(viewport.transform);
    if (matrix === null) {
      throw new Error(`page ${pageNumber} has no usable viewport transform`);
    }
    const content = await page.getTextContent();
    const runs: PlacedRun[] = [];
    for (const item of content.items) {
      const run = readTextRun(item);
      if (run !== null) {
        runs.push(placeRun(run, descentOf(content.styles, run.fontName), matrix));
      }
    }
    return { lines: groupLines(runs), width: viewport.width, height: viewport.height };
  } finally {
    page.cleanup();
  }
}

/** Appends a page's spans; returns `true` when the line cap cut the page short. */
function appendSpans(spans: PdfSpan[], layout: PageLayout, page: number): boolean {
  for (const [index, line] of layout.lines.entries()) {
    if (line.text.length < MIN_SPAN_CHARS) {
      continue;
    }
    if (spans.length >= MAX_SPAN_LINES) {
      return true;
    }
    spans.push({
      // The line index counts every line on the page, including the short ones
      // not indexed, as the legacy ids did — ids stay stable if the minimum moves.
      spanId: `p${page}_l${index}`,
      page,
      ordinal: spans.length,
      text: line.text,
      x0: round2(line.x0),
      top: round2(line.top),
      x1: round2(line.x1),
      bottom: round2(line.bottom),
      pageWidth: round2(layout.width),
      pageHeight: round2(layout.height),
    });
  }
  return false;
}

/**
 * One parse feeds both the text and the span index. The legacy system read
 * text with pypdf and spans with pdfplumber, and the two disagreed about
 * hyphenation and table cells — so a quote grounded in one was sometimes not
 * found in the other. Here they are the same lines.
 */
async function readDocument(pdf: PdfJs.PDFDocumentProxy, maxChars: number): Promise<PdfExtraction> {
  const pageCount = pdf.numPages;
  const collector = new TextCollector(maxChars);
  const pages: string[] = [];
  const spans: PdfSpan[] = [];
  const failedPages: number[] = [];
  let spansTruncated = pageCount > MAX_SPAN_PAGES;

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    const wantSpans = pageNumber <= MAX_SPAN_PAGES && spans.length < MAX_SPAN_LINES;
    if (collector.full && !wantSpans) {
      break;
    }
    let layout: PageLayout;
    try {
      layout = await readPage(pdf, pageNumber);
    } catch {
      // A damaged page costs its own text and highlights, not the file's: the
      // tail of a long bidding document is where malformed pages sit, and the
      // qualification table is usually near the front.
      failedPages.push(pageNumber);
      pages.push('');
      continue;
    }
    const pageText = layout.lines
      .map((line) => line.text)
      .filter((line) => line !== '')
      .join('\n');
    pages.push(pageText);
    collector.add(pageNumber === 1 ? pageText : `\n\n${pageText}`);
    if (wantSpans && appendSpans(spans, layout, pageNumber)) {
      spansTruncated = true;
    }
  }

  const { text, truncated } = collector.finish();
  return {
    format: 'pdf',
    text,
    pageCount,
    hasTextLayer: hasUsefulText(text),
    truncated,
    pages,
    spans,
    spansTruncated,
    failedPages,
  };
}

function openFailure(pdfjs: typeof PdfJs, error: Error): ExtractionOutcome {
  if (error instanceof pdfjs.PasswordException) {
    return {
      kind: 'failed',
      format: 'pdf',
      reason: 'encrypted',
      detail: 'the PDF is password-protected',
    };
  }
  return {
    kind: 'failed',
    format: 'pdf',
    reason: 'malformed',
    detail: `pdf.js could not open the file: ${error.message}`,
  };
}

/**
 * PDF text and line geometry through pdf.js's Node build.
 *
 * In Node pdf.js runs its "worker" on the main thread (no worker thread is
 * spawned), and the options below keep it to parsing: no font loading, no
 * system fonts, no network or WASM fetches, no XFA, no image decoders.
 * The bytes are copied first because pdf.js takes ownership of the buffer it
 * is given (it is transferred and detached), and the caller still needs them.
 */
export async function extractPdf(bytes: Uint8Array, maxChars: number): Promise<ExtractionOutcome> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    verbosity: pdfjs.VerbosityLevel.ERRORS,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    useWasm: false,
    enableXfa: false,
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false,
    disableRange: true,
    disableStream: true,
    disableAutoFetch: true,
    stopAtErrors: false,
  });
  try {
    let pdf: PdfJs.PDFDocumentProxy;
    try {
      pdf = await task.promise;
    } catch (error) {
      return openFailure(pdfjs, ensureError(error));
    }
    return { kind: 'ok', extraction: await readDocument(pdf, maxChars) };
  } finally {
    await task.destroy();
  }
}
