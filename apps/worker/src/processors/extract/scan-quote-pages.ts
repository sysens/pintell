import type { ScanCheck, TextPageSpan } from '@pintell/contracts';
import { QuoteMatcher } from '@pintell/domain/text';

/**
 * The page of a transcription that holds each quote whole, or null when no
 * single page does (a quote that runs over a page break, or a text whose
 * record keeps no page spans). The first page that holds it wins, as the
 * first occurrence wins in the quote check itself.
 */
export function quotePages(
  text: string,
  spans: readonly TextPageSpan[],
  quotes: readonly string[],
): (number | null)[] {
  const pages = spans.map((span) => ({
    page: span.page,
    matcher: new QuoteMatcher(text.slice(span.start, span.end)),
  }));
  return quotes.map((quote) => pages.find(({ matcher }) => matcher.contains(quote))?.page ?? null);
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
 */
export function compareReadings(
  quotes: readonly string[],
  pages: readonly (number | null)[],
  second: ReadonlyMap<number, string>,
): ScanCheck[] {
  const matchers = new Map<number, QuoteMatcher>();
  return quotes.map((quote, index) => {
    const page = pages[index] ?? null;
    const reading = page === null ? undefined : second.get(page);
    if (page === null || reading === undefined) {
      return 'unchecked';
    }
    const matcher = matchers.get(page) ?? new QuoteMatcher(plain(reading));
    matchers.set(page, matcher);
    return matcher.contains(quote) ? 'confirmed' : 'differs';
  });
}
