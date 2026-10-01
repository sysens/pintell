import { canonical } from '../../text/canonical.js';
import { foldWithOffsets, originalRange, type FoldedText } from '../../text/fold.js';
import { quoteNeedle } from '../../text/quote.js';

/**
 * Where on a page a quote sits.
 *
 * The model is never asked for positions. Handing it a line-numbered document
 * and asking for line ids would replace the verbatim quote — what grounding is
 * measured on — with a reference nobody can check, and make the highlight a
 * second claim the model can get wrong. Instead the already-grounded quote is
 * found in the page index by exact match, so a highlight is never a new claim.
 * When the match fails there is no highlight; the quote is still shown.
 */

/** One line of one PDF page with the rectangle it occupies (points, origin top-left). */
export interface SpanLine {
  /** Human-legible on purpose ("p3_l12"): it appears in payloads and the DOM. */
  readonly spanId: string;
  readonly page: number;
  readonly order: number;
  readonly text: string;
  readonly x0: number;
  readonly top: number;
  readonly x1: number;
  readonly bottom: number;
  /** Carried per line so a client can scale the box onto a canvas of any width. */
  readonly pageWidth: number;
  readonly pageHeight: number;
}

/**
 * Bounds on indexing one PDF. The cap is on indexing, not on the file: page
 * 300 is still served, it simply carries no highlight — a degraded feature,
 * where a request spending a minute in a PDF parser would be a broken one.
 * Lines shorter than `minLineChars` (bullets, page numbers, table rules) can
 * never distinguish a quote.
 */
export const SPAN_INDEX_LIMITS = { maxPages: 120, maxLines: 12_000, minLineChars: 2 } as const;

/** A piece a quote covers, with offsets within that piece's canonical text. */
export interface PieceHit {
  readonly key: string;
  readonly start: number;
  readonly end: number;
}

/**
 * A source's pieces as one searchable string with an offset map, built once
 * and reused for every quote of a tender.
 *
 * Each piece is canonicalised on its own and the results joined with one
 * space — never the join canonicalised — because canonicalisation collapses
 * whitespace and would shift every offset after the first run, drifting the
 * highlight further down the page the deeper the quote sat.
 */
export class Locator {
  private readonly ranges: {
    readonly key: string;
    readonly start: number;
    readonly end: number;
  }[] = [];
  private readonly haystack: FoldedText;

  constructor(pieces: Iterable<readonly [key: string, text: string]>) {
    const parts: string[] = [];
    let cursor = 0;
    for (const [key, raw] of pieces) {
      const piece = canonical(raw);
      if (piece === '') {
        continue;
      }
      if (parts.length > 0) {
        cursor += 1;
      }
      this.ranges.push({ key, start: cursor, end: cursor + piece.length });
      cursor += piece.length;
      parts.push(piece);
    }
    this.haystack = foldWithOffsets(parts.join(' '));
  }

  static overSpans(spans: readonly SpanLine[]): Locator {
    return new Locator(spans.map((span) => [span.spanId, span.text] as const));
  }

  /**
   * Every piece the quote covers — overlap, not containment, since a quote
   * almost always starts and ends mid-line. An empty list is a normal answer:
   * two PDF parsers disagree about hyphenation and table cells, and a quote
   * may sit past the index cap. No fuzzy fallback: a box on a line that does
   * not say what the card says would be read as proof of a claim it does not
   * support.
   */
  find(quote: string | null | undefined): PieceHit[] {
    const needle = quoteNeedle(quote);
    if (needle === '') {
      return [];
    }
    const at = this.haystack.folded.indexOf(needle);
    if (at < 0) {
      return [];
    }
    const [start, end] = originalRange(this.haystack, at, at + needle.length);
    return this.ranges
      .filter((range) => range.start < end && range.end > start)
      .map((range) => ({
        key: range.key,
        start: Math.max(start - range.start, 0),
        end: Math.min(end, range.end) - range.start,
      }));
  }

  locate(quote: string | null | undefined): string[] {
    return this.find(quote).map((hit) => hit.key);
  }
}

/**
 * Each `[id, quote]` mapped onto the span ids it covers. Ids with no match are
 * absent rather than present with an empty list: the client renders "no
 * highlight" from the absence, and two spellings of one state is how a UI
 * starts treating one of them as an error.
 */
export function locateAll(
  quotes: Iterable<readonly [id: string, quote: string]>,
  spans: readonly SpanLine[],
): Record<string, string[]> {
  const locator = Locator.overSpans(spans);
  const found = new Map<string, string[]>();
  for (const [id, quote] of quotes) {
    const ids = locator.locate(quote);
    if (ids.length > 0) {
      found.set(id, ids);
    }
  }
  // `fromEntries` defines own properties, so an id such as "__proto__" stays data.
  return Object.fromEntries(found);
}
