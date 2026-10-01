import { describe, expect, it } from 'vitest';

import { extractL1 } from './extract.js';
import { parseMoney, primaryAmounts, toMoney } from './money.js';
import { importanceFromWording, yearFloor } from './rules.js';

function amounts(text: string): { amount: number; currency: string }[] {
  return parseMoney(text).map(toMoney);
}

describe('parseMoney', () => {
  it('reads codes and symbols before the amount', () => {
    expect(amounts('USD 22,400,000.00 and US$ 4,000,000 and $5,000 and €1,200')).toEqual([
      { amount: 22_400_000, currency: 'USD' },
      { amount: 4_000_000, currency: 'USD' },
      { amount: 5_000, currency: 'USD' },
      { amount: 1_200, currency: 'EUR' },
    ]);
  });

  it('reads every corpus currency', () => {
    const text = 'UZS 1 KGS 2 TJS 3 GEL 4 MDL 5 UAH 6 EUR 7';
    expect(amounts(text).map((money) => money.currency)).toEqual([
      'UZS',
      'KGS',
      'TJS',
      'GEL',
      'MDL',
      'UAH',
      'EUR',
    ]);
  });

  it('reads codes and currency words after the amount', () => {
    expect(amounts('5,000,000 USD, 3 000 000 000 soums and 2 million US dollars')).toEqual([
      { amount: 5_000_000, currency: 'USD' },
      { amount: 3_000_000_000, currency: 'UZS' },
      { amount: 2_000_000, currency: 'USD' },
    ]);
  });

  it('scales million, billion, mln, bn and an attached m', () => {
    expect(amounts('EUR 1.2 million; USD 3 bn; UZS 7 mln; USD 5m; USD 1.25 billion')).toEqual([
      { amount: 1_200_000, currency: 'EUR' },
      { amount: 3_000_000_000, currency: 'USD' },
      { amount: 7_000_000, currency: 'UZS' },
      { amount: 5_000_000, currency: 'USD' },
      { amount: 1_250_000_000, currency: 'USD' },
    ]);
  });

  it('does not read a code inside a word, a continental amount or a following year', () => {
    expect(amounts('AUSD 5')).toEqual([]);
    expect(amounts('EUR 5.000.000,00')).toEqual([]);
    expect(amounts('USD 100 2020 contracts')).toEqual([{ amount: 100, currency: 'USD' }]);
  });

  it('keeps to the currency a sentence states first', () => {
    const found = parseMoney('USD 1,000,000 or the equivalent in UZS 12,500,000,000');
    expect(primaryAmounts(found).map(toMoney)).toEqual([{ amount: 1_000_000, currency: 'USD' }]);
    const [draft] = extractL1(
      '<p>Minimum average annual turnover of USD 1,000,000 or the equivalent in UZS 12,500,000,000.</p>',
    );
    expect(draft?.expression.kind === 'scalar' && draft.expression.value).toEqual({
      amount: 1_000_000,
      currency: 'USD',
    });
  });
});

describe('rule helpers', () => {
  it('reads importance off the sentence the way the extraction prompt defines it', () => {
    expect(importanceFromWording('Bidders failing this requirement shall be rejected.')).toBe(
      'high',
    );
    expect(importanceFromWording('ISO 14001 certification is desirable.')).toBe('low');
    expect(importanceFromWording('Minimum average annual turnover of USD 1.')).toBe('medium');
  });

  it('computes a year floor from the window, the notice year, or an explicit range', () => {
    expect(yearFloor('within the last ten (10) years', 2026)).toBe(2017);
    expect(yearFloor('during the past 3 years', 2026)).toBe(2024);
    expect(yearFloor('within the last ten (10) years (2016-2025)', 2026)).toBe(2016);
    expect(yearFloor('(2025-2016)', null)).toBe(2016);
    expect(yearFloor('within the last ten (10) years', null)).toBeNull();
  });

  it('marks a gated turnover requirement high', () => {
    const [draft] = extractL1(
      '<p>Bids from bidders without an average annual turnover of USD 2,000,000 shall be rejected.</p>',
    );
    expect(draft?.importance).toBe('high');
  });

  it('does not read an amount as a contract count', () => {
    expect(
      extractL1('<p>Experience in contracts with a value of at least 5,000,000 is required.</p>'),
    ).toEqual([]);
  });
});
