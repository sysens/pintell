/** A sentence, as `[start, end)` offsets into the canonical text it came from. */
export interface Span {
  start: number;
  end: number;
}

/**
 * Sentence boundary: a full stop, question or exclamation mark followed by
 * whitespace and a capital (any script) or an opening parenthesis. Deliberately
 * conservative — it under-splits rather than over-splits, because a quote that
 * carries a neighbouring clause is still findable in the source while a quote
 * cut in half may not be. The legacy pattern required `[A-Z]` and so never
 * split Russian text at all.
 */
const SENTENCE_BOUNDARY = /(?<=[.!?])\s+(?=[\p{Lu}(])/gu;

/**
 * Abbreviations whose full stop is not a sentence end: the ones that actually
 * occur in procurement notices, each of which was costing a truncated quote.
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

/**
 * Sentences of canonical text as offsets, in order. Offsets rather than
 * strings so every consumer can slice the source literally: a chunk or a
 * bounded payload is then byte-identical to that stretch of the document, and
 * a quote verified against it is verified against the document.
 */
export function sentenceSpans(text: string): Span[] {
  const spans: Span[] = [];
  let start = 0;
  for (const match of text.matchAll(SENTENCE_BOUNDARY)) {
    const piece = trimSpan(text, start, match.index);
    const previous = spans[spans.length - 1];
    if (piece !== null && previous !== undefined && endsWithAbbreviation(text, previous)) {
      previous.end = piece.end;
    } else if (piece !== null) {
      spans.push(piece);
    }
    start = match.index + match[0].length;
  }
  const last = trimSpan(text, start, text.length);
  const previous = spans[spans.length - 1];
  if (last !== null && previous !== undefined && endsWithAbbreviation(text, previous)) {
    previous.end = last.end;
  } else if (last !== null) {
    spans.push(last);
  }
  return spans;
}

/** The sentences themselves. */
export function sentences(text: string): string[] {
  return sentenceSpans(text).map((span) => text.slice(span.start, span.end));
}

function endsWithAbbreviation(text: string, span: Span): boolean {
  const sentence = text.slice(span.start, span.end);
  return ABBREVIATIONS.some((abbreviation) => sentence.endsWith(abbreviation));
}

function trimSpan(text: string, start: number, end: number): Span | null {
  let from = start;
  let to = end;
  while (from < to && /\s/u.test(text.charAt(from))) {
    from += 1;
  }
  while (to > from && /\s/u.test(text.charAt(to - 1))) {
    to -= 1;
  }
  return from < to ? { start: from, end: to } : null;
}
