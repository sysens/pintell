import { describe, expect, it } from 'vitest';

import { compareReadings, quotePages } from './scan-quote-pages.js';

const PAGE_1 = 'Terms of Reference. The assignment starts in March.';
const PAGE_2 = 'Team Leader | at least 15 years of experience | 12 months';
const TEXT = `${PAGE_1}\n\n${PAGE_2}`;
const SPANS = [
  { page: 1, start: 0, end: PAGE_1.length },
  { page: 2, start: PAGE_1.length + 2, end: TEXT.length },
];

describe('quotePages', () => {
  it('finds the page that holds a quote, as the quote check matches it', () => {
    const quotes = ['team leader | at least 15 years', 'The assignment starts in March.'];
    expect(quotePages(TEXT, SPANS, quotes)).toEqual([2, 1]);
  });

  it('names no page for a quote that runs over a page break or is nowhere', () => {
    expect(quotePages(TEXT, SPANS, ['starts in March. Team Leader', 'Deputy Team Leader'])).toEqual(
      [null, null],
    );
  });

  it('names no page when the record keeps no spans', () => {
    expect(quotePages(TEXT, [], ['Team Leader'])).toEqual([null]);
  });
});

describe('compareReadings', () => {
  const quotes = ['Team Leader | at least 15 years', 'The assignment starts in March.'];
  const pages = [2, 1];

  it('confirms a quote the second reading of its page holds too', () => {
    const second = new Map([
      [1, PAGE_1],
      [2, PAGE_2],
    ]);
    expect(compareReadings(quotes, pages, second)).toEqual(['confirmed', 'confirmed']);
  });

  it('says a quote differs when the second reading gives the page other words', () => {
    // One digit: what the first reading may have misread, or the second.
    const second = new Map([
      [1, PAGE_1],
      [2, PAGE_2.replace('15 years', '16 years')],
    ]);
    expect(compareReadings(quotes, pages, second)).toEqual(['differs', 'confirmed']);
  });

  it('leaves a quote unchecked when its page was not read again or is not known', () => {
    expect(compareReadings(quotes, [2, null], new Map([[1, PAGE_1]]))).toEqual([
      'unchecked',
      'unchecked',
    ]);
  });

  it('does not let emphasis marks of the second reading make the same words differ', () => {
    const second = new Map([[2, '**Team Leader** | at least 15 years of experience']]);
    expect(compareReadings([quotes[0] ?? ''], [2], second)).toEqual(['confirmed']);
  });
});
