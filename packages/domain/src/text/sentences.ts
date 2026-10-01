/**
 * Sentence splitting over canonical text, for quoting and for chunking.
 *
 * A requirement's evidence is the sentence it was read from. Anything smaller
 * tends to quote a number without the condition attached to it, which looks
 * grounded while proving nothing. The split is deliberately conservative — it
 * under-splits rather than over-splits — because a quote that carries a
 * neighbouring clause is still findable in the source, while a quote cut in
 * half may not be.
 */

/** A half-open character range `[start, end)`. */
export interface TextRange {
  readonly start: number;
  readonly end: number;
}

/**
 * A sentence ends at `.`, `!` or `?` followed by space and a capital letter or
 * an opening bracket. `\p{Lu}` rather than `[A-Z]`: Russian-language documents
 * are read too, and an ASCII-only class left them as one sentence per page.
 */
const BOUNDARY_RE = /(?<=[.!?])\s+(?=[\p{Lu}(])/gu;

/**
 * Tokens whose full stop is not a sentence end. Each one cost a truncated
 * quote in real notices; the Russian ones cover the address and amount
 * abbreviations Russian-language tender documents use ("г. Ташкент").
 */
const ABBREVIATIONS = new Set([
  'No.',
  'Nos.',
  'no.',
  'Ltd.',
  'Inc.',
  'Co.',
  'Corp.',
  'St.',
  'approx.',
  'Approx.',
  'i.e.',
  'e.g.',
  'U.S.',
  'Mr.',
  'Mrs.',
  'Ms.',
  'Dr.',
  'Prof.',
  'Art.',
  'Sec.',
  'Para.',
  'para.',
  'vs.',
  'Ref.',
  'Fig.',
  'Vol.',
  'Dept.',
  'г.',
  'гг.',
  'ул.',
  'д.',
  'т.е.',
  'т.д.',
  'т.п.',
  'т.к.',
  'ст.',
  'п.',
  'пп.',
  'им.',
  'руб.',
  'тыс.',
  'млн.',
  'млрд.',
]);

function endsWithAbbreviation(text: string, end: number): boolean {
  const lastSpace = text.lastIndexOf(' ', end - 1);
  const token = text.slice(lastSpace + 1, end).replace(/^[("'[]+/, '');
  return ABBREVIATIONS.has(token);
}

function trimmed(text: string, start: number, end: number): TextRange | null {
  let from = start;
  let to = end;
  while (from < to && /\s/.test(text.charAt(from))) {
    from += 1;
  }
  while (to > from && /\s/.test(text.charAt(to - 1))) {
    to -= 1;
  }
  return from < to ? { start: from, end: to } : null;
}

/** Sentence ranges within `text`, which is expected to be canonical. Never empty ranges. */
export function sentenceRanges(text: string): TextRange[] {
  const ranges: TextRange[] = [];
  const push = (start: number, end: number): void => {
    const range = trimmed(text, start, end);
    if (range !== null) {
      ranges.push(range);
    }
  };
  let start = 0;
  for (const boundary of text.matchAll(BOUNDARY_RE)) {
    if (endsWithAbbreviation(text, boundary.index)) {
      continue;
    }
    push(start, boundary.index);
    start = boundary.index + boundary[0].length;
  }
  push(start, text.length);
  return ranges;
}

/** The sentences of canonical `text`, for quoting. */
export function splitSentences(text: string): string[] {
  return sentenceRanges(text).map((range) => text.slice(range.start, range.end));
}
