import type { PdfBox } from '@pintell/contracts';
import { documentSpans, type Executor } from '@pintell/db';
import { asc, sql } from 'drizzle-orm';

/**
 * The shortest line the PDF extractor indexes as a span (`MIN_SPAN_CHARS` in
 * `@pintell/documents`): a one-character line is a bullet, a page number or a
 * table rule. Such lines are in the document text but have no span.
 */
const MIN_SPAN_CHARS = 2;

export interface SpanLine {
  documentId: string;
  page: number;
  spanId: string;
  ordinal: number;
  text: string;
  x0: number;
  top: number;
  x1: number;
  bottom: number;
  pageWidth: number;
  pageHeight: number;
}

export interface PdfPageKey {
  documentId: string;
  page: number;
}

/** Where a PDF passage sits, line by line, for the citation dock. */
export interface PdfLocation {
  page: number;
  pageWidth: number;
  pageHeight: number;
  spanIds: string[];
  /** One rectangle per covered line, top-left origin, PDF points. */
  boxes: PdfBox[];
}

/** Every span on the given pages, in reading order. */
export function spanQuery(db: Executor, pages: readonly PdfPageKey[]) {
  if (pages.length === 0) {
    throw new RangeError('The span lookup needs at least one page');
  }
  const keys = sql.join(
    pages.map((key) => sql`(${key.documentId}::uuid, ${key.page}::int)`),
    sql`, `,
  );
  return db
    .select({
      documentId: documentSpans.documentId,
      page: documentSpans.page,
      spanId: documentSpans.spanId,
      ordinal: documentSpans.ordinal,
      text: documentSpans.text,
      x0: documentSpans.x0,
      top: documentSpans.top,
      x1: documentSpans.x1,
      bottom: documentSpans.bottom,
      pageWidth: documentSpans.pageWidth,
      pageHeight: documentSpans.pageHeight,
    })
    .from(documentSpans)
    .where(sql`(${documentSpans.documentId}, ${documentSpans.page}) in (${keys})`)
    .orderBy(asc(documentSpans.documentId), asc(documentSpans.page), asc(documentSpans.ordinal));
}

export function pageKey(key: PdfPageKey): string {
  return `${key.documentId}|${String(key.page)}`;
}

/** What may separate two indexed lines in the page text: whitespace and lines too short to index. */
function onlyUnindexedLines(gap: string): boolean {
  // `.length`, as the extractor measures a line (UTF-16 units), so the two agree.
  return gap.split(/\s+/u).every((token) => token.length < MIN_SPAN_CHARS);
}

/**
 * The spans a PDF chunk covers, or none.
 *
 * The rule: on the chunk's page, the run of consecutive spans (reading order)
 * whose texts tile the chunk's text from its first character to its last,
 * separated only by whitespace and by lines too short to have a span. That is
 * how the PDF chunker built the chunk — whole lines of one page, joined by the
 * newlines of the page text — so the run it finds is the run the chunker
 * packed. Anything that does not tile exactly yields no spans: the citation
 * then falls back to text offsets instead of drawing boxes over lines the
 * passage may not contain. Highlights are located by exact match, never
 * guessed.
 */
export function coveringSpans<T extends { text: string }>(
  chunkText: string,
  pageSpans: readonly T[],
): T[] {
  const body = chunkText.trim();
  if (body === '') {
    return [];
  }
  for (let first = 0; first < pageSpans.length; first += 1) {
    const head = pageSpans[first];
    if (head === undefined || head.text === '' || !body.startsWith(head.text)) {
      continue;
    }
    const run: T[] = [head];
    let cursor = head.text.length;
    for (let next = first + 1; cursor < body.length && next < pageSpans.length; next += 1) {
      const span = pageSpans[next];
      if (span === undefined || span.text === '') {
        break;
      }
      const found = body.indexOf(span.text, cursor);
      if (found < 0 || !onlyUnindexedLines(body.slice(cursor, found))) {
        break;
      }
      run.push(span);
      cursor = found + span.text.length;
    }
    if (cursor === body.length) {
      return run;
    }
  }
  return [];
}

export function pdfLocationOf(page: number, run: readonly SpanLine[]): PdfLocation | null {
  const head = run[0];
  if (head === undefined) {
    return null;
  }
  return {
    page,
    pageWidth: head.pageWidth,
    pageHeight: head.pageHeight,
    spanIds: run.map((span) => span.spanId),
    boxes: run.map((span) => ({ x0: span.x0, top: span.top, x1: span.x1, bottom: span.bottom })),
  };
}

/** Groups span rows by page for `coveringSpans`. */
export function spansByPage(rows: readonly SpanLine[]): Map<string, SpanLine[]> {
  const pages = new Map<string, SpanLine[]>();
  for (const row of rows) {
    const key = pageKey(row);
    const list = pages.get(key);
    if (list === undefined) {
      pages.set(key, [row]);
    } else {
      list.push(row);
    }
  }
  return pages;
}
