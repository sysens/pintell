import { describe, expect, it } from 'vitest';

import { compressPassage } from './compress.js';
import { retrievalLimit, selectPassages } from './selection.js';

const passage = (noticeId: string, content: string) => ({ noticeId, content });
const ids = (passages: { noticeId: string | null }[]) => passages.map((row) => row.noticeId);

describe('what reaches the context window', () => {
  it('lets a paragraph repeated across notices take one slot', () => {
    const boilerplate =
      'The bidder shall confirm availability of certified specialists in the staff of the company providing installation and commissioning of software in the Republic of Uzbekistan.';
    const kept = selectPassages(
      [
        passage('OP1', boilerplate),
        passage('OP2', boilerplate),
        passage('OP3', boilerplate),
        passage('OP4', 'Average annual turnover must be at least USD 3,000,000.'),
      ],
      { limit: 16, scopedToNotice: false },
    );
    expect(ids(kept)).toEqual(['OP1', 'OP4']);
  });

  it('does not let a different figure make two copies different', () => {
    const template = (figure: string) =>
      `Average annual turnover for the last three years must be at least USD ${figure}.`;
    const kept = selectPassages(
      [passage('OP1', template('1,000,000')), passage('OP2', template('9,500,000'))],
      {
        limit: 16,
        scopedToNotice: false,
      },
    );
    expect(ids(kept)).toEqual(['OP1']);
  });

  it('caps one notice at three passages for an unscoped question', () => {
    const many = Array.from({ length: 6 }, (_, index) =>
      passage('OP1', `Requirement number ${String(index)} of this tender.`),
    );
    const kept = selectPassages(
      [...many, passage('OP2', 'A different tender, with its own requirement.')],
      {
        limit: 8,
        scopedToNotice: false,
      },
    );
    expect(ids(kept)).toEqual(['OP1', 'OP1', 'OP1', 'OP2']);
  });

  it('lets a question about one tender be answered from it alone', () => {
    const many = Array.from({ length: 6 }, (_, index) =>
      passage('OP1', `Requirement number ${String(index)} of this tender.`),
    );
    expect(selectPassages(many, { limit: 8, scopedToNotice: true })).toHaveLength(6);
  });

  it('asks retrieval for more than the answer shows', () => {
    expect(retrievalLimit(4)).toBe(8);
  });

  it('shows a thin result thin rather than padding it', () => {
    const same =
      'Interested eligible bidders may obtain further information and inspect the bidding documents at the address given below during office hours.';
    const kept = selectPassages(
      [0, 1, 2].map((index) => passage(`OP${String(index)}`, same)),
      {
        limit: 2,
        scopedToNotice: false,
      },
    );
    expect(ids(kept)).toEqual(['OP0']);
  });

  it('never calls two short passages copies of each other', () => {
    const kept = selectPassages(
      [passage('OP1', 'Lot 1: USD 250,000.'), passage('OP2', 'Lot 2: USD 900,000.')],
      {
        limit: 16,
        scopedToNotice: false,
      },
    );
    expect(ids(kept)).toEqual(['OP1', 'OP2']);
  });
});

describe('compressPassage', () => {
  it('keeps figures and currency exactly and drops markup', () => {
    const compressed = compressPassage('<p>average annual turnover of   USD 22.4 million</p>', {
      maxChars: 200,
    });
    expect(compressed).toContain('USD 22.4 million');
    expect(compressed).not.toContain('<p>');
  });

  it('collapses whitespace runs but keeps paragraphs', () => {
    expect(compressPassage('First line.\n\n\n\nSecond    line.', { maxChars: 200 })).toBe(
      'First line.\n\nSecond line.',
    );
  });

  it('prints a title the passage opens with only once', () => {
    expect(
      compressPassage('Road rehabilitation works. The bidder shall demonstrate turnover.', {
        maxChars: 200,
        title: 'Road rehabilitation works',
      }),
    ).toBe('The bidder shall demonstrate turnover.');
  });

  it('cuts an over-budget passage on a word and says so', () => {
    const compressed = compressPassage('word '.repeat(200), { maxChars: 50 });
    expect(compressed.length).toBeLessThanOrEqual(52);
    expect(compressed.endsWith('…')).toBe(true);
    expect(compressed.endsWith('wor …')).toBe(false);
  });

  it('removes zero-width and control characters', () => {
    const text = `USD${String.fromCharCode(0x200b)} 22.4${String.fromCharCode(0x0c)} million`;
    expect(compressPassage(text, { maxChars: 100 })).toBe('USD 22.4 million');
  });
});
