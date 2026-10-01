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
