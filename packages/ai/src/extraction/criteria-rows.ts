import { canonical } from '@pintell/domain/text';

/**
 * The numbered rows of a qualification-criteria table, and the rows a reading
 * returned no requirement for.
 *
 * EBRD's and the World Bank's Section III/IV state one criterion per table
 * row, numbered and marked "Must meet requirement" per bidder type:
 *   "2.3 Financial Solvency | A Participant shall not: be bankrupt; … | Must meet requirement | …"
 * Read whole at the low effort L3 uses, the model returns every row in some
 * readings and stops at six of ten in others, with nothing in the answer
 * telling the two apart (2026-12-03, EBRD-43048406: 5, 6, 10, 10, 6 rows in
 * five readings of one text, every one ending normally). The rows are plain to
 * find in the text, so the ones no quote came from are asked for again, alone.
 */

/** A row number, its title, and its first cell: "2.3 Financial Solvency |". */
const ROW_START = /^(\d{1,2}\.\d{1,2})\.?\s+[^|]{2,200}\|/u;

/** The cell that makes a row a criterion: English, and the Russian copies' wording. */
const MUST_MEET = /\bmust\s+meet\b|должн\S*\s+(?:отвечать|соответствовать)/iu;

/** Lines that end a row and open the next part of the table: its title, header and period. */
const TABLE_BREAK =
  /^(?:table\s+\d|таблица\s+\d|criteria\s*\||критери\S*\s*\||period\s*:|период\s*:)/iu;

/** Fewer criterion rows than this is not a criteria table. */
export const MIN_CRITERIA_ROWS = 3;

/** A row runs over at most this many lines (a cell with paragraphs). */
const MAX_ROW_LINES = 15;

/** Heading lines kept with a row, so the model sees its table's period and columns. */
const MAX_CONTEXT_LINES = 6;

/** The text asked about again is cut here; rows past it wait for the next reading. */
export const MAX_REREAD_CHARS = 30_000;

export interface CriteriaRow {
  /** "2.3" */
  readonly number: string;
  /** The row's lines as the document has them. */
  readonly lines: readonly string[];
  /** The heading lines of the table part the row is in: title, column header, period. */
  readonly context: readonly string[];
}

/**
 * The numbered rows marked "must meet" of the criteria tables in a document's
 * line-preserving text (`canonicalLines`); none unless there are at least
 * `MIN_CRITERIA_ROWS`, so a document that merely numbers its paragraphs is left
 * alone. A contents page lists the same numbers without cells and is skipped.
 */
export function criteriaRows(text: string): CriteriaRow[] {
  const lines = text.split('\n');
  const rows: CriteriaRow[] = [];
  // The lines since the last row, and the heading of the rows now being read:
  // consecutive rows share the heading the first of them came under.
  let pending: string[] = [];
  let context: readonly string[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? '';
    const start = ROW_START.exec(line);
    if (start === null) {
      pending = [...pending, line].slice(-MAX_CONTEXT_LINES);
      index += 1;
      continue;
    }
    if (pending.length > 0) {
      context = pending;
      pending = [];
    }
    const span = [line];
    let next = index + 1;
    while (next < lines.length && span.length < MAX_ROW_LINES) {
      const following = lines[next] ?? '';
      if (ROW_START.test(following) || TABLE_BREAK.test(following)) {
        break;
      }
      span.push(following);
      next += 1;
    }
    if (MUST_MEET.test(span.join(' '))) {
      rows.push({ number: start[1] ?? '', lines: span, context });
    }
    index = next;
  }
  return rows.length >= MIN_CRITERIA_ROWS ? rows : [];
}

/**
 * The rows no quote comes from. A quote is found in a row by its canonical
 * start, so a quote of the whole row, of its requirement cell, or of one
 * sentence of it all count; one the verifier will reject (altered) does not.
 */
export function rowsWithoutQuote(
  rows: readonly CriteriaRow[],
  quotes: readonly string[],
): CriteriaRow[] {
  const starts = quotes
    .map((quote) => canonical(quote).slice(0, 80))
    .filter((start) => start !== '');
  return rows.filter((row) => {
    const body = canonical(row.lines.join('\n'));
    return !starts.some((start) => body.includes(start));
  });
}

/**
 * The text a second request reads: each row under its table's heading lines,
 * a heading written once for the rows that share it, in document order. Every
 * line is the document's own, so a quote copied from here is found in it.
 */
export function rowsExtract(rows: readonly CriteriaRow[]): string {
  const out: string[] = [];
  let heading = '';
  for (const row of rows) {
    const next = row.context.join('\n');
    const block = [...(next !== '' && next !== heading ? row.context : []), ...row.lines].join(
      '\n',
    );
    if (out.join('\n').length + block.length > MAX_REREAD_CHARS) {
      break;
    }
    if (next !== '') {
      heading = next;
    }
    out.push(block);
  }
  return out.join('\n');
}
