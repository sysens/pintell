import { canonical } from './canonical.js';
import { foldCase, foldWithOffsets, originalRange, type FoldedText } from './fold.js';
import type { TextRange } from './sentences.js';

/**
 * Exact-match quote search over canonical text.
 *
 * Exact, case-insensitive substring — never fuzzy. A near-match would let a
 * paraphrase or an invented figure ("USD 380,000" for "USD 280,000") pass as
 * grounded, and the grounding rate is only a measurement if a miss is a miss.
 * Quotes that genuinely straddle a page break or a table cell are the known
 * cost of that choice, and are counted rather than papered over.
 */

/** The folded canonical form a quote is searched for as. Empty when nothing is left. */
export function quoteNeedle(quote: string | null | undefined): string {
  return foldCase(canonical(quote));
}

/** Whether `quote` appears in `source`, both in canonical form, ignoring case. */
export function containsQuote(
  source: string | null | undefined,
  quote: string | null | undefined,
): boolean {
  const needle = quoteNeedle(quote);
  if (needle === '') {
    return false;
  }
  return foldCase(canonical(source)).includes(needle);
}

/**
 * One source, canonicalised and folded once, searched for many quotes.
 *
 * Canonicalising a 250 000-character document is the expensive half; a run
 * that grounds twenty proposals against one document should pay for it once.
 */
export class QuoteMatcher {
  /** The canonical source text every returned range indexes into. */
  readonly text: string;
  private readonly folded: FoldedText;

  constructor(source: string | null | undefined) {
    this.text = canonical(source);
    this.folded = foldWithOffsets(this.text);
  }

  contains(quote: string | null | undefined): boolean {
    return this.find(quote) !== null;
  }

  /** Where the quote sits in `text`, or null. The first occurrence wins. */
  find(quote: string | null | undefined): TextRange | null {
    const needle = quoteNeedle(quote);
    if (needle === '') {
      return null;
    }
    const at = this.folded.folded.indexOf(needle);
    if (at < 0) {
      return null;
    }
    const [start, end] = originalRange(this.folded, at, at + needle.length);
    return { start, end };
  }
}
