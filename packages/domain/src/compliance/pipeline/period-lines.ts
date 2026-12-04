import { canonical } from '../../text/canonical.js';

/**
 * The period a criteria table states once for its rows. EBRD's Section IV
 * heads each part of its tables with a line such as "Period: from 01/2021 to
 * deadline for submission of proposals", and the experience rows under it
 * read "a minimum of two (2) contracts … completed": a reading writes the
 * floor `completed_year >= 2021`, and the row's own quote holds no 2021. The
 * line is found above the quote in the document's text (one line per row, as
 * `canonicalLines` keeps it), within the same part of the table.
 */

const PERIOD_LINE = /^(?:period|période|periode|период)\s*:/iu;

/** A new part of the table: the period above it belongs to other rows ("Tableau3." too). */
const TABLE_LINE = /^(?:table|tableau|таблица)\s*\d/iu;

/** Lines looked back over: a table part's heading and the rows before this one. */
const LOOK_BACK = 30;

/** The characters of a quote's start that find its line. */
const QUOTE_START = 60;

export class PeriodLines {
  readonly #lines = new Map<string, readonly string[]>();

  constructor(private readonly texts: ReadonlyMap<string, string>) {}

  /** The period line above the row `quote` comes from in document `documentId`; '' when none. */
  of(documentId: string | null, quote: string): string {
    const lines = documentId === null ? undefined : this.linesOf(documentId);
    const start = canonical(quote).slice(0, QUOTE_START);
    if (lines === undefined || start === '') {
      return '';
    }
    const at = lines.findIndex((line) => line.includes(start));
    for (let index = at - 1; at > 0 && index >= Math.max(0, at - LOOK_BACK); index -= 1) {
      const line = lines[index] ?? '';
      if (PERIOD_LINE.test(line)) {
        return line;
      }
      if (TABLE_LINE.test(line)) {
        return '';
      }
    }
    return '';
  }

  private linesOf(documentId: string): readonly string[] | undefined {
    const cached = this.#lines.get(documentId);
    if (cached !== undefined) {
      return cached;
    }
    const text = this.texts.get(documentId);
    if (text === undefined) {
      return undefined;
    }
    const lines = text.split('\n').map((line) => canonical(line));
    this.#lines.set(documentId, lines);
    return lines;
  }
}
