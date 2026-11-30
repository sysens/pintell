import type { ScanTranscription } from '@pintell/ai/transcription';
import { type TextPageSpan, TRANSCRIPTION_GAPS_PREFIX } from '@pintell/contracts';
import { DEFAULT_MAX_TEXT_CHARS, TextCollector } from '@pintell/documents/extract';

/** A scan's transcription as the document's text, and what is known to be missing from it. */
export interface TranscribedText {
  readonly text: string;
  /** The text stopped at the extractor's own cap. */
  readonly truncated: boolean;
  /** Why the text is incomplete, for the document row; null when every page was read. */
  readonly note: string | null;
  readonly pagesRead: number;
  /** Pages no answer gave, ascending. */
  readonly missingPages: readonly number[];
  /** Places inside the pages read that the transcriber marked instead of guessing. */
  readonly illegibleMarks: number;
  /** Where the text of each page that has any stands in `text`. */
  readonly pageSpans: readonly TextPageSpan[];
}

/** What stands between two pages in the text, as the PDF extractor separates them. */
export const PAGE_BREAK = '\n\n';

/** The line that stands, in the stored text, where a page was not transcribed. */
export function missingPageLine(page: number): string {
  return `[page ${String(page)} was not transcribed]`;
}

/** `7, 19-21`: page numbers with runs folded, so a long gap stays a short note. */
export function pageRanges(pages: readonly number[]): string {
  const ranges: string[] = [];
  let start: number | null = null;
  let previous: number | null = null;
  const close = (): void => {
    if (start !== null && previous !== null) {
      ranges.push(start === previous ? String(start) : `${String(start)}-${String(previous)}`);
    }
  };
  for (const page of pages) {
    if (previous !== null && page === previous + 1) {
      previous = page;
      continue;
    }
    close();
    start = page;
    previous = page;
  }
  close();
  return ranges.join(', ');
}

/**
 * Lays a transcription out as the document's text: its pages in order,
 * separated as the PDF extractor separates pages, capped at the same length.
 *
 * A page that was not transcribed is not skipped silently. Its place holds a
 * line saying so, which the reading model and any person see in the text, and
 * the gaps are named in the note the document row keeps for operators.
 */
export function transcribedText(
  transcription: Pick<ScanTranscription, 'pages'>,
  pageCount: number,
  maxChars: number = DEFAULT_MAX_TEXT_CHARS,
): TranscribedText {
  const read = new Map(transcription.pages.map((page) => [page.page, page]));
  const collector = new TextCollector(maxChars);
  const missingPages: number[] = [];
  const laid: TextPageSpan[] = [];
  let length = 0;
  for (let page = 1; page <= pageCount; page += 1) {
    const transcribed = read.get(page);
    if (transcribed === undefined) {
      missingPages.push(page);
    }
    // NUL-free here, as the collector would make it, so the offsets below hold.
    const text = (transcribed?.text ?? missingPageLine(page)).replaceAll('\u0000', '');
    if (text === '') {
      continue;
    }
    const piece = length === 0 ? text : `${PAGE_BREAK}${text}`;
    collector.add(piece);
    length += piece.length;
    if (transcribed !== undefined) {
      laid.push({ page, start: length - text.length, end: length });
    }
  }
  const { text, truncated } = collector.finish();
  const note =
    missingPages.length === 0
      ? null
      : `${TRANSCRIPTION_GAPS_PREFIX}pages ${pageRanges(missingPages)} of ${String(pageCount)} not read`;
  return {
    text,
    truncated,
    note,
    pagesRead: pageCount - missingPages.length,
    missingPages,
    illegibleMarks: transcription.pages.reduce((sum, page) => sum + page.illegibleMarks, 0),
    // Only a span that reads back as its page is kept: the cap may have cut the last ones.
    pageSpans: laid.filter(
      (span) => text.slice(span.start, span.end) === read.get(span.page)?.text,
    ),
  };
}
