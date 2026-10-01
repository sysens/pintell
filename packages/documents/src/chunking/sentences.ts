/** A half-open range `[start, end)` into a text. */
export interface TextRange {
  readonly start: number;
  readonly end: number;
}

/**
 * Sentence boundary: `.`, `!` or `?`, whitespace, then an upper-case letter or
 * `(` — or a paragraph break. Deliberately conservative (it under-splits
 * rather than over-splits): a quote carrying a neighbouring clause is still
 * findable in the source, a quote cut in half may not be.
 *
 * `\p{Lu}` rather than the legacy `[A-Z]`: the legacy pattern never split
 * Russian or Uzbek-Cyrillic text, so a whole Cyrillic notice was one
 * "sentence" and one oversized chunk.
 */
const BOUNDARY = /(?<=[.!?])\s+(?=[\p{Lu}(])|\n[^\S\n]*\n\s*/gu;

/**
 * Abbreviations whose full stop is not a sentence end. Short on purpose: these
 * are the ones that occur in procurement notices, and each cost a truncated
 * quote in the legacy system.
 */
const ABBREVIATIONS = [
  'No.',
  'Nos.',
  'Ltd.',
  'Inc.',
  'Co.',
  'St.',
  'approx.',
  'i.e.',
  'e.g.',
  'U.S.',
];

function trimRange(text: string, start: number, end: number): TextRange {
  let from = start;
  let to = end;
  while (from < to && /\s/.test(text.charAt(from))) {
    from += 1;
  }
  while (to > from && /\s/.test(text.charAt(to - 1))) {
    to -= 1;
  }
  return { start: from, end: to };
}

/**
 * Sentences of `text` as exact ranges, in order.
 *
 * Ranges rather than strings: the legacy splitter returned strings (re-joined
 * with a single space after an abbreviation) and the chunker then searched for
 * them, so a sentence following "No." across a line break could not be found
 * and silently vanished from the index. A range cannot drift.
 */
export function sentenceRanges(text: string): TextRange[] {
  const pieces: TextRange[] = [];
  let cursor = 0;
  for (const match of text.matchAll(BOUNDARY)) {
    pieces.push(trimRange(text, cursor, match.index));
    cursor = match.index + match[0].length;
  }
  pieces.push(trimRange(text, cursor, text.length));

  const merged: TextRange[] = [];
  for (const piece of pieces) {
    if (piece.start === piece.end) {
      continue;
    }
    const previous = merged.at(-1);
    const previousText = previous === undefined ? '' : text.slice(previous.start, previous.end);
    if (
      previous !== undefined &&
      ABBREVIATIONS.some((abbreviation) => previousText.endsWith(abbreviation))
    ) {
      merged[merged.length - 1] = { start: previous.start, end: piece.end };
    } else {
      merged.push(piece);
    }
  }
  return merged;
}

/** Sentences of `text` as strings. */
export function splitSentences(text: string): string[] {
  return sentenceRanges(text).map((range) => text.slice(range.start, range.end));
}

/**
 * Cuts one over-long range into pieces of at most `max` characters, at the
 * last whitespace before the limit (or at the limit when there is none),
 * never inside a surrogate pair. Each piece is an exact range of the text.
 */
export function splitRange(text: string, range: TextRange, max: number): TextRange[] {
  const pieces: TextRange[] = [];
  let start = range.start;
  while (range.end - start > max) {
    let cut = start + max;
    while (cut > start && !/\s/.test(text.charAt(cut))) {
      cut -= 1;
    }
    if (cut === start) {
      cut = start + max;
      const code = text.charCodeAt(cut - 1);
      if (code >= 0xd800 && code <= 0xdbff && cut - 1 > start) {
        cut -= 1;
      }
    }
    const piece = trimRange(text, start, cut);
    if (piece.end > piece.start) {
      pieces.push(piece);
    }
    start = trimRange(text, cut, range.end).start;
  }
  if (range.end > start) {
    pieces.push({ start, end: range.end });
  }
  return pieces;
}
