import type { ScanCheck, TextPageSpan } from '@pintell/contracts';
import { QuoteMatcher } from '@pintell/domain/text';

import { PAGE_BREAK } from './scan-text.js';

/**
 * The pages of a transcription whose text holds a quote: one page, or two
 * that adjoin in the text when the quote runs over the break between them.
 */
export type QuotePages = readonly [number] | readonly [number, number];

interface HeldText {
  readonly pages: QuotePages;
  readonly matcher: QuoteMatcher;
}

/**
 * Each pair of pages that follow each other in the text with nothing but the
 * break between them, as the text lays them out. A page left out of the text
 * (one without any) does not part them; a line standing for a page that was
 * not transcribed does.
 */
function pageBreaks(text: string, spans: readonly TextPageSpan[]): HeldText[] {
  const ordered = [...spans].sort((a, b) => a.start - b.start);
  return ordered.flatMap((span, index) => {
    const next = ordered[index + 1];
    if (next === undefined || text.slice(span.end, next.start).trim() !== '') {
      return [];
    }
    const pages: QuotePages = [span.page, next.page];
    return [{ pages, matcher: new QuoteMatcher(text.slice(span.start, next.end)) }];
  });
}

/**
 * The pages of a transcription that hold each quote, or null when none do (a
 * quote that is nowhere in the text, or a text whose record keeps no page
 * spans). A single page that holds the quote whole wins over a page break, and
 * the first one wins, as the first occurrence wins in the quote check itself.
 */
export function quotePages(
  text: string,
  spans: readonly TextPageSpan[],
  quotes: readonly string[],
): (QuotePages | null)[] {
  const pages: HeldText[] = spans.map((span) => ({
    pages: [span.page],
    matcher: new QuoteMatcher(text.slice(span.start, span.end)),
  }));
  // Built only for a quote no page holds alone: most quotes never need them.
  let breaks: HeldText[] | null = null;
  return quotes.map((quote) => {
    const held =
      pages.find(({ matcher }) => matcher.contains(quote)) ??
      (breaks ??= pageBreaks(text, spans)).find(({ matcher }) => matcher.contains(quote));
    return held?.pages ?? null;
  });
}

/**
 * A reading without the emphasis marks a model sometimes wraps printed bold
 * or italics in. The prompt asks for none; a pair that slips through must not
 * make two readings of the same words differ.
 */
function plain(reading: string): string {
  return reading.replace(/\*\*|__/gu, '');
}

/**
 * Holds each quote against the second reading of its page, by the same exact
 * match the quote check uses. A quote the second reading holds too is
 * `confirmed`: two readings of the page, made apart, give the same words. One
 * it does not hold `differs`, and nothing here says which reading is right.
 *
 * A quote that runs over a page break is held against the second readings of
 * both its pages, laid end to end as the text lays out the first: each page
 * was still read alone, so the two readings remain apart from the first.
 */
export function compareReadings(
  quotes: readonly string[],
  pages: readonly (QuotePages | null)[],
  second: ReadonlyMap<number, string>,
): ScanCheck[] {
  const matchers = new Map<string, QuoteMatcher>();
  return quotes.map((quote, index) => {
    const held = pages[index] ?? null;
    if (held === null) {
      return 'unchecked';
    }
    const readings: string[] = [];
    for (const page of held) {
      const reading = second.get(page);
      if (reading === undefined) {
        return 'unchecked';
      }
      readings.push(plain(reading));
    }
    const key = held.join('+');
    const matcher = matchers.get(key) ?? new QuoteMatcher(readings.join(PAGE_BREAK));
    matchers.set(key, matcher);
    return matcher.contains(quote) ? 'confirmed' : 'differs';
  });
}
