import { ILLEGIBLE_MARK, NO_TEXT_MARK } from './transcription-prompt.js';

/** A line that opens a page: `<<<PAGE 3>>>`, alone on its line. */
const MARKER_LINE = /^[ \t]*<<<PAGE (\d+)>>>[ \t]*$/gmu;

export interface ParsedPages {
  /** Page number within the PDF that was sent, to its text; a page without text is `''`. */
  readonly pages: ReadonlyMap<number, string>;
  /** Pages asked for that the answer does not hold, ascending. */
  readonly missing: readonly number[];
}

function cleaned(text: string): string {
  const trimmed = text.trim();
  return trimmed === NO_TEXT_MARK ? '' : trimmed;
}

/**
 * Splits one answer into its pages.
 *
 * Text is never dropped for being misnumbered: a section whose number is
 * outside the PDF, or repeats, is appended to the page before it. A page the
 * answer does not open is `missing` — it is reported, never filled in.
 *
 * `cutOff` says the answer stopped at `max_tokens`: its last page is then
 * incomplete and counts as missing, because half a page stored as a whole one
 * would hide exactly the loss a reader has to know about.
 */
export function parsePages(
  answer: string,
  pageCount: number,
  options: { readonly cutOff?: boolean } = {},
): ParsedPages {
  const markers = [...answer.matchAll(MARKER_LINE)];
  const pages = new Map<number, string>();
  if (markers.length === 0) {
    // A one-page answer without its marker is still that page's text.
    if (pageCount === 1 && options.cutOff !== true && answer.trim() !== '') {
      pages.set(1, cleaned(answer));
    }
    return { pages, missing: missingOf(pages, pageCount) };
  }
  let current: number | null = null;
  let last: number | null = null;
  for (const [index, marker] of markers.entries()) {
    const start = marker.index + marker[0].length;
    const end = markers[index + 1]?.index ?? answer.length;
    const text = cleaned(answer.slice(start, end));
    const numbered = Number(marker[1]);
    const valid = numbered >= 1 && numbered <= pageCount && !pages.has(numbered);
    current = valid ? numbered : current;
    if (current === null) {
      continue;
    }
    const before = pages.get(current);
    pages.set(current, before === undefined || before === '' ? text : `${before}\n${text}`.trim());
    last = current;
  }
  if (options.cutOff === true && last !== null) {
    pages.delete(last);
  }
  return { pages, missing: missingOf(pages, pageCount) };
}

function missingOf(pages: ReadonlyMap<number, string>, pageCount: number): number[] {
  const missing: number[] = [];
  for (let page = 1; page <= pageCount; page += 1) {
    if (!pages.has(page)) {
      missing.push(page);
    }
  }
  return missing;
}

/** How many places of a page the transcriber marked as unreadable. */
export function illegibleMarks(text: string): number {
  return text.split(ILLEGIBLE_MARK).length - 1;
}
