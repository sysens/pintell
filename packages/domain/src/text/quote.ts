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
 * cost of that choice, and are counted rather than papered over. The one
 * allowance is `findAround`: a quote cut down to the stretch the source does
 * hold is an exact match again, and the caller counts each cut.
 */

/** A letter or a digit: what a word is made of, in any script. */
const WORD_CHAR = /[\p{L}\p{N}]/u;

function inWord(text: string, index: number): boolean {
  return WORD_CHAR.test(text.charAt(index));
}

/** `[start, end)` pulled in to whole words and trimmed: an edge inside a word moves to that word's far side. */
function wholeWords(text: string, start: number, end: number): [number, number] {
  let from = start;
  if (from > 0 && inWord(text, from - 1)) {
    while (from < end && inWord(text, from)) {
      from += 1;
    }
  }
  let to = end;
  if (to < text.length && inWord(text, to)) {
    while (to > from && inWord(text, to - 1)) {
      to -= 1;
    }
  }
  while (from < to && text.charAt(from).trim() === '') {
    from += 1;
  }
  while (to > from && text.charAt(to - 1).trim() === '') {
    to -= 1;
  }
  return [from, to];
}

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

  /**
   * The longest stretch of `quote` around `anchor` that the source holds, or
   * null when it holds the anchor nowhere among the quote's own words.
   *
   * A row copied out of a flattened table can skip the fragment of a
   * neighbouring cell that the text layer dropped into its middle, and is then
   * not in the source as a whole although each half of it is. What comes back
   * is still an exact match: a range of the source, never the quote, grown
   * from one place the anchor stands in both, and ending on whole words, so an
   * "Engineer" is not found inside "Engineering". Whether the stretch is
   * enough to stand for the quote is the caller's decision.
   */
  findAround(
    quote: string | null | undefined,
    anchor: string | null | undefined,
  ): TextRange | null {
    const needle = quoteNeedle(quote);
    const core = quoteNeedle(anchor);
    if (core === '') {
      return null;
    }
    const source = this.folded.folded;
    let best: readonly [number, number] | null = null;
    for (
      let inQuote = needle.indexOf(core);
      inQuote >= 0;
      inQuote = needle.indexOf(core, inQuote + 1)
    ) {
      for (let at = source.indexOf(core); at >= 0; at = source.indexOf(core, at + 1)) {
        let start = at;
        for (let back = inQuote; back > 0 && start > 0; back -= 1, start -= 1) {
          if (source.charAt(start - 1) !== needle.charAt(back - 1)) {
            break;
          }
        }
        let end = at + core.length;
        for (let ahead = inQuote + core.length; ahead < needle.length; ahead += 1, end += 1) {
          if (source.charAt(end) !== needle.charAt(ahead)) {
            break;
          }
        }
        const [from, to] = wholeWords(source, start, end);
        const holdsAnchor = from <= at && to >= at + core.length;
        if (holdsAnchor && (best === null || to - from > best[1] - best[0])) {
          best = [from, to];
        }
      }
    }
    if (best === null) {
      return null;
    }
    const [start, end] = originalRange(this.folded, best[0], best[1]);
    return { start, end };
  }
}
