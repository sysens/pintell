import type { ComparableValue, ExpressionNode, Money, ProfileValue } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { rates, requirement, solo } from './__fixtures__/bids.js';
import {
  addDecimal,
  decimalFromNumber,
  decimalToString,
  parseDecimal,
  toScaledInteger,
} from './decimal.js';
import { convertMinor, minorDigits, type FxRates } from './money.js';
import { evaluateRequirement } from './requirement.js';

const usd = (amount: number): Money => ({ amount, currency: 'USD' });
const eur = (amount: number): Money => ({ amount, currency: 'EUR' });

function verdict(
  declared: ProfileValue,
  threshold: ComparableValue,
  options: { unit?: string; op?: '>=' | '==' | '<'; fx?: FxRates } = {},
): [string, string | null] {
  const node: ExpressionNode = {
    kind: 'scalar',
    key: 'turnover',
    op: options.op ?? '>=',
    value: threshold,
    ...(options.unit === undefined ? {} : { unit: options.unit }),
  };
  const result = evaluateRequirement(requirement(node), solo({ turnover: declared }), {
    fx: options.fx ?? null,
  });
  return [result.verdict, result.unknownReason];
}

describe('money comparison (rewrite decision R8)', () => {
  it('compares amounts in the same currency', () => {
    expect(verdict(usd(12_000_000), usd(10_000_000))).toEqual(['satisfied', null]);
    expect(verdict(usd(8_000_000), usd(10_000_000))).toEqual(['failed', null]);
  });

  it('never compares different currencies as bare numbers', () => {
    expect(verdict(eur(12_000_000), usd(10_000_000))).toEqual(['unknown', 'currency_mismatch']);
  });

  it('converts through an injected rate when one is known', () => {
    expect(verdict(eur(10_000_000), usd(10_500_000), { fx: rates({ 'EUR>USD': 1.08 }) })).toEqual([
      'satisfied',
      null,
    ]);
    expect(verdict(eur(9_000_000), usd(10_500_000), { fx: rates({ 'EUR>USD': 1.08 }) })).toEqual([
      'failed',
      null,
    ]);
  });

  it('treats a missing, zero, negative or non-finite rate as no rate', () => {
    for (const rate of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(verdict(eur(1), usd(1), { fx: rates({ 'EUR>USD': rate }) })).toEqual([
        'unknown',
        'currency_mismatch',
      ]);
    }
    expect(verdict(eur(1), usd(1), { fx: rates({ 'USD>EUR': 0.9 }) })).toEqual([
      'unknown',
      'currency_mismatch',
    ]);
  });

  it('does not guess the currency of a plain declared number', () => {
    expect(verdict(12_000_000, usd(10_000_000))).toEqual(['unknown', 'currency_mismatch']);
  });

  it('does not compare money with a threshold that has no currency', () => {
    expect(verdict(usd(12_000_000), 10_000_000)).toEqual(['unknown', 'currency_mismatch']);
    expect(verdict(usd(5), 3, { unit: 'years' })).toEqual(['unknown', 'unit_mismatch']);
  });

  it('compares plain numbers when neither side carries a currency', () => {
    expect(verdict(12, 10, { unit: 'years' })).toEqual(['satisfied', null]);
    expect(verdict('12', 10)).toEqual(['satisfied', null]);
  });

  it('reads a legacy threshold — a number with a currency code as its unit — as money', () => {
    expect(verdict(usd(12_000_000), 10_000_000, { unit: 'USD' })).toEqual(['satisfied', null]);
    expect(verdict(12_000_000, 10_000_000, { unit: 'USD' })).toEqual([
      'unknown',
      'currency_mismatch',
    ]);
  });

  it('compares at the currency minor unit', () => {
    expect(verdict(usd(1234.567), usd(1234.57), { op: '==' })).toEqual(['satisfied', null]);
    expect(
      verdict({ amount: 100.4, currency: 'JPY' }, { amount: 100, currency: 'jpy' }, { op: '==' }),
    ).toEqual(['satisfied', null]);
  });
});

describe('money in record filters', () => {
  const node: ExpressionNode = {
    kind: 'count',
    entity: 'contracts',
    op: '>=',
    value: 2,
    where: [{ field: 'value', op: '>=', value: usd(5_000_000) }],
  };

  it('converts record values and leaves unconvertible records undecided', () => {
    const bid = solo({}, { contracts: [{ value: usd(6_000_000) }, { value: eur(5_000_000) }] });
    const withoutRate = evaluateRequirement(requirement(node), bid);
    expect([withoutRate.verdict, withoutRate.unknownReason]).toEqual([
      'unknown',
      'currency_mismatch',
    ]);
    expect(
      evaluateRequirement(requirement(node), bid, { fx: rates({ 'EUR>USD': 1.1 }) }).verdict,
    ).toBe('satisfied');
  });

  it('prefers asking for a blank field over reporting a currency problem', () => {
    const bid = solo({}, { contracts: [{ value: eur(5_000_000) }, {}] });
    expect(evaluateRequirement(requirement(node), bid).unknownReason).toBe('missing_record_fields');
  });
});

describe('exact decimals', () => {
  it('adds without float drift', () => {
    const tenth = decimalFromNumber(0.1);
    const fifth = decimalFromNumber(0.2);
    expect(tenth && fifth && decimalToString(addDecimal(tenth, fifth))).toBe('0.3');
  });

  it('parses exponents and refuses absurd ones', () => {
    expect(decimalToString(parseDecimal('1e21') ?? { units: 0n, scale: 0 })).toBe(
      '1000000000000000000000',
    );
    expect(
      decimalFromNumber(1e-7) &&
        decimalToString(decimalFromNumber(1e-7) ?? { units: 0n, scale: 0 }),
    ).toBe('0.0000001');
    expect(parseDecimal('1e999999')).toBeNull();
    expect(parseDecimal('NaN')).toBeNull();
    expect(parseDecimal('12,34')).toBeNull();
    expect(parseDecimal('-.5')).toEqual({ units: -5n, scale: 1 });
  });

  it('rounds to minor units half away from zero', () => {
    expect(toScaledInteger(parseDecimal('2.345') ?? { units: 0n, scale: 0 }, 2)).toBe(235n);
    expect(toScaledInteger(parseDecimal('-2.345') ?? { units: 0n, scale: 0 }, 2)).toBe(-235n);
    expect(convertMinor(100n, 'EUR', 'JPY', 160.5)).toBe(161n);
    expect(convertMinor(1000n, 'JPY', 'USD', 0.0063)).toBe(630n);
    expect([minorDigits('KWD'), minorDigits('UZS'), minorDigits('KRW')]).toEqual([3, 2, 0]);
  });
});
