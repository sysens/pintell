import { describe, expect, it } from 'vitest';

import { compareReadings, quotePages } from './scan-quote-pages.js';
import { missingPageLine, transcribedText } from './scan-text.js';

const PAGE_1 = 'Terms of Reference. The assignment starts in March.';
const PAGE_2 = 'Team Leader | at least 15 years of experience | 12 months';
const TEXT = `${PAGE_1}\n\n${PAGE_2}`;
const SPANS = [
  { page: 1, start: 0, end: PAGE_1.length },
  { page: 2, start: PAGE_1.length + 2, end: TEXT.length },
];

/** The firm-level sentence of a real scan, which runs from its page 6 to its page 7. */
const PAGE_6 = 'Опыт Консультанта (компании) — не менее трёх аналогичных заданий за последние 10';
const PAGE_7 = 'лет; опыт участия в проектах, финансируемых Всемирным банком.';
const OVER_THE_BREAK = 'не менее трёх аналогичных заданий за последние 10 лет; опыт участия';

function scan(...pages: (readonly [number, string])[]) {
  const last = Math.max(...pages.map(([page]) => page));
  return transcribedText(
    { pages: pages.map(([page, text]) => ({ page, text, illegibleMarks: 0 })) },
    last,
  );
}

describe('quotePages', () => {
  it('finds the page that holds a quote, as the quote check matches it', () => {
    const quotes = ['team leader | at least 15 years', 'The assignment starts in March.'];
    expect(quotePages(TEXT, SPANS, quotes)).toEqual([[2], [1]]);
  });

  it('names both pages of a quote that runs over the break between them', () => {
    expect(quotePages(TEXT, SPANS, ['starts in March. Team Leader'])).toEqual([[1, 2]]);
    const { text, pageSpans } = scan([6, PAGE_6], [7, PAGE_7]);
    expect(quotePages(text, pageSpans, [OVER_THE_BREAK])).toEqual([[6, 7]]);
  });

  it('names one page for a quote it holds whole, never the break that holds it too', () => {
    const { text, pageSpans } = scan([1, 'Cover'], [2, 'Team Leader, 15 years']);
    expect(quotePages(text, pageSpans, ['Team Leader'])).toEqual([[2]]);
  });

  it('reads past a page without text, but not past one that was not transcribed', () => {
    // Page 2 is a drawing: pages 1 and 3 follow each other in the text.
    const drawing = scan([1, 'The assignment starts'], [2, ''], [3, 'in March.']);
    expect(quotePages(drawing.text, drawing.pageSpans, ['starts in March'])).toEqual([[1, 3]]);
    // Page 2 was never read: its line stands between them, and no quote runs over it.
    const gap = scan([1, 'The assignment starts'], [3, 'in March.']);
    expect(gap.text).toContain(missingPageLine(2));
    expect(quotePages(gap.text, gap.pageSpans, ['starts in March'])).toEqual([null]);
  });

  it('names no page for a quote that is nowhere, or when the record keeps no spans', () => {
    expect(quotePages(TEXT, SPANS, ['Deputy Team Leader'])).toEqual([null]);
    expect(quotePages(TEXT, [], ['Team Leader'])).toEqual([null]);
  });
});

describe('compareReadings', () => {
  const quotes = ['Team Leader | at least 15 years', 'The assignment starts in March.'];
  const pages = [[2], [1]] as const;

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
    expect(compareReadings(quotes, [[2], null], new Map([[1, PAGE_1]]))).toEqual([
      'unchecked',
      'unchecked',
    ]);
  });

  it('does not let emphasis marks of the second reading make the same words differ', () => {
    const second = new Map([[2, '**Team Leader** | at least 15 years of experience']]);
    expect(compareReadings([quotes[0] ?? ''], [[2]], second)).toEqual(['confirmed']);
  });

  it('holds a quote over a page break against the second readings of both pages', () => {
    const both = new Map([
      [6, PAGE_6],
      [7, PAGE_7],
    ]);
    expect(compareReadings([OVER_THE_BREAK], [[6, 7]], both)).toEqual(['confirmed']);
    // Either half read otherwise is a difference.
    const otherwise = new Map([
      [6, PAGE_6.replace('последние 10', 'последние 15')],
      [7, PAGE_7],
    ]);
    expect(compareReadings([OVER_THE_BREAK], [[6, 7]], otherwise)).toEqual(['differs']);
    // One page read again is not enough to check it.
    expect(compareReadings([OVER_THE_BREAK], [[6, 7]], new Map([[6, PAGE_6]]))).toEqual([
      'unchecked',
    ]);
  });

  it('keeps the readings of a break apart from those of its pages alone', () => {
    const second = new Map([
      [6, PAGE_6],
      [7, PAGE_7],
    ]);
    const held = [[6], [6, 7], [7]] as const;
    const asked = ['за последние 10', OVER_THE_BREAK, 'за последние 10 лет'];
    expect(compareReadings(asked, held, second)).toEqual(['confirmed', 'confirmed', 'differs']);
  });
});
