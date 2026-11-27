import { describe, expect, it } from 'vitest';

import { foldCase, foldWithOffsets, originalRange } from './fold.js';
import { containsQuote, QuoteMatcher } from './quote.js';
import { sentenceRanges, splitSentences } from './sentences.js';

/** One paragraph of a real notice body, as the column holds it: HTML with entities. */
const SOURCE =
  '<p>All Bids must be accompanied by a Bid Security of USD 280,000.00.</p>' +
  '<p>The Bidders&rsquo; qualification requirements include a minimum average ' +
  'annual turnover of USD 28,000,000.00 over the past three years.</p>';

describe('containsQuote', () => {
  it('finds a quote copied from the source', () => {
    expect(containsQuote(SOURCE, 'a Bid Security of USD 280,000.00')).toBe(true);
  });

  it('survives markup and entities on the source side', () => {
    expect(containsQuote(SOURCE, "The Bidders' qualification requirements include")).toBe(true);
  });

  it('ignores case, because documents repeat headings in capitals', () => {
    expect(containsQuote(SOURCE, 'ALL BIDS MUST BE ACCOMPANIED')).toBe(true);
  });

  it('refuses a paraphrase and an invented figure', () => {
    expect(containsQuote(SOURCE, 'a bid security of about 280 thousand dollars')).toBe(false);
    expect(containsQuote(SOURCE, 'a Bid Security of USD 380,000.00')).toBe(false);
  });

  it('never matches an empty quote or an empty source', () => {
    expect(containsQuote(SOURCE, '')).toBe(false);
    expect(containsQuote(SOURCE, '<p> </p>')).toBe(false);
    expect(containsQuote('', 'a Bid Security')).toBe(false);
    expect(containsQuote(null, null)).toBe(false);
  });
});

describe('QuoteMatcher', () => {
  it('returns the quote range in the canonical text', () => {
    const matcher = new QuoteMatcher(SOURCE);
    const range = matcher.find('usd 28,000,000.00');
    expect(range).not.toBeNull();
    expect(range && matcher.text.slice(range.start, range.end)).toBe('USD 28,000,000.00');
  });

  it('keeps offsets exact after a character whose folded form is longer', () => {
    const matcher = new QuoteMatcher('Straße Nr. 5 and USD 7');
    const range = matcher.find('usd 7');
    expect(range && matcher.text.slice(range.start, range.end)).toBe('USD 7');
  });
});

describe('foldCase', () => {
  it('folds each code point without context, so a final sigma folds like any sigma', () => {
    expect(foldCase('ΟΔΟΣ')).toBe(foldCase('ΟΔΟΣ'.toLowerCase()));
    expect(foldCase('ΣΑ').startsWith(foldCase('Σ'))).toBe(true);
  });

  it('expands characters the way full case folding does', () => {
    expect(foldCase('Maß')).toBe('mass');
  });

  it('maps a match inside an expanded character back to the whole character', () => {
    const folded = foldWithOffsets('Maß 5');
    expect(folded.folded).toBe('mass 5');
    expect(originalRange(folded, 3, 6)).toEqual([2, 5]);
    expect(originalRange(folded, 2, 2)).toEqual([2, 2]);
  });
});

describe('splitSentences', () => {
  it('splits on a full stop followed by a capital', () => {
    expect(splitSentences('First one. Second one? Third!')).toEqual([
      'First one.',
      'Second one?',
      'Third!',
    ]);
  });

  it('does not split after an abbreviation', () => {
    expect(splitSentences('Credit No. 7425 is open. See Section III.')).toEqual([
      'Credit No. 7425 is open.',
      'See Section III.',
    ]);
    expect(splitSentences('Contracts approx. Ten were signed.')).toHaveLength(1);
  });

  it('splits Russian text and keeps Russian abbreviations whole', () => {
    expect(splitSentences('Адрес: г. Ташкент. Срок подачи заявок истекает.')).toEqual([
      'Адрес: г. Ташкент.',
      'Срок подачи заявок истекает.',
    ]);
  });

  it('does not split before a lower-case word or a digit', () => {
    expect(splitSentences('USD 5 mln. per year. 3 contracts are required.')).toHaveLength(1);
  });

  it('returns trimmed, non-empty ranges', () => {
    const text = 'One.   Two.';
    expect(sentenceRanges(text).map((range) => text.slice(range.start, range.end))).toEqual([
      'One.',
      'Two.',
    ]);
    expect(splitSentences('')).toEqual([]);
  });
});

/** One staffing-table row as a PDF text layer hands it over: its cells interleaved. */
const TABLE_ROW =
  'Высшее техническое образование\n35 рабочих\n16 Инженер сметчик 1 (экономика в строительстве), стаж\n' +
  'дней\nработы не менее 10 лет.\nИтого 596 дней';

describe('the stretch of a quote a source holds', () => {
  const held = (source: string, quote: string, anchor: string): string | null => {
    const matcher = new QuoteMatcher(source);
    const range = matcher.findAround(quote, anchor);
    return range === null ? null : matcher.text.slice(range.start, range.end);
  };

  it('is the row up to the cell fragment the quote skipped', () => {
    const quote =
      'Высшее техническое образование 35 рабочих 16 Инженер сметчик 1 (экономика в строительстве), стаж работы не менее 10 лет.';
    expect(containsQuote(TABLE_ROW, quote)).toBe(false);
    expect(held(TABLE_ROW, quote, 'Инженер сметчик')).toBe(
      'Высшее техническое образование 35 рабочих 16 Инженер сметчик 1 (экономика в строительстве), стаж',
    );
  });

  it('grows from the place where it is longest, not the first one', () => {
    const source = 'The Team Leader reports monthly. K-1 Team Leader, 15 years, 36 months.';
    expect(held(source, 'K-1 Team Leader, 15 years, home office', 'Team Leader')).toBe(
      'K-1 Team Leader, 15 years,',
    );
  });

  it('ends on whole words of the source', () => {
    const source = 'Civil Engineering works are supervised by the Engineer.';
    expect(held(source, 'Civil Engineer with ten years', 'Civil Engineer')).toBeNull();
  });

  it('is nothing when the anchor is not in the quote, or not in the source', () => {
    expect(held(TABLE_ROW, '16 Инженер сметчик 1', 'Геодезист')).toBeNull();
    expect(
      held('Filler describing the works.', 'A Team Leader with 15 years', 'Team Leader'),
    ).toBeNull();
    expect(held(TABLE_ROW, '16 Инженер сметчик 1', '')).toBeNull();
  });
});
