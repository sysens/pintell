import type { VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { EMPTY_CAPABILITY, ROAD_TENDER, STRONG_CAPABILITY } from './__fixtures__/inputs.js';
import { scoreFinancial } from './financial.js';
import { convertMoney, fxFromQuotes } from './money.js';
import type { FxRates } from './types.js';

const ECB: FxRates = fxFromQuotes('EUR', { USD: 1.08, UZS: 13_800 });
const turnover = (amount: number, currency: string): VendorCapability => ({
  scalars: { annual_turnover_avg: { amount, currency } },
  collections: {},
});

describe('scoreFinancial', () => {
  it('meets the target at 1.5x the estimated value', () => {
    expect(scoreFinancial(ROAD_TENDER, STRONG_CAPABILITY)).toEqual({
      score: 100,
      reasons: [{ code: 'financial_turnover_met', params: { ratio: 3, target: 1.5 } }],
    });
  });

  it('scales below the target', () => {
    expect(scoreFinancial(ROAD_TENDER, turnover(1_500_000, 'USD'))).toEqual({
      score: 50,
      reasons: [{ code: 'financial_turnover_short', params: { ratio: 0.75, target: 1.5 } }],
    });
  });

  it('converts through the stated rate', () => {
    // EUR 2,777,778 * 1.08 = USD 3,000,000 = 1.5x the estimate.
    const result = scoreFinancial(ROAD_TENDER, turnover(2_777_778, 'EUR'), ECB);
    expect(result.score).toBe(100);
    const uzsTender = {
      ...ROAD_TENDER,
      estimatedValue: { amount: 27_600_000_000, currency: 'UZS' },
    };
    expect(scoreFinancial(uzsTender, turnover(2_000_000, 'EUR'), ECB).reasons[0]).toEqual({
      code: 'financial_turnover_short',
      params: { ratio: 1, target: 1.5 },
    });
  });

  it('excludes itself rather than scoring zero when no rate connects the currencies', () => {
    expect(scoreFinancial(ROAD_TENDER, turnover(9_000_000, 'EUR'))).toEqual({
      score: null,
      reasons: [{ code: 'financial_currency_mismatch', params: { from: 'EUR', to: 'USD' } }],
    });
    expect(scoreFinancial(ROAD_TENDER, turnover(9_000_000, 'KZT'), ECB).reasons[0]?.code).toBe(
      'financial_currency_mismatch',
    );
  });

  it('is unknown without an estimate or a declared turnover', () => {
    expect(scoreFinancial({ ...ROAD_TENDER, estimatedValue: null }, STRONG_CAPABILITY)).toEqual({
      score: null,
      reasons: [{ code: 'financial_unknown', params: { missing: 'estimated_value' } }],
    });
    expect(
      scoreFinancial(
        { ...ROAD_TENDER, estimatedValue: { amount: 0, currency: 'USD' } },
        STRONG_CAPABILITY,
      ).score,
    ).toBeNull();
    expect(scoreFinancial(ROAD_TENDER, EMPTY_CAPABILITY)).toEqual({
      score: null,
      reasons: [{ code: 'financial_unknown', params: { missing: 'annual_turnover_avg' } }],
    });
  });

  it('refuses a turnover declared without a currency', () => {
    const bare: VendorCapability = { scalars: { annual_turnover_avg: 5_000_000 }, collections: {} };
    expect(scoreFinancial(ROAD_TENDER, bare)).toEqual({
      score: null,
      reasons: [{ code: 'financial_unknown', params: { invalid: 'annual_turnover_avg' } }],
    });
  });
});

describe('convertMoney', () => {
  it('passes the same currency through, whatever its case', () => {
    expect(convertMoney({ amount: 10, currency: 'usd' }, 'USD', null)).toBe(10);
  });

  it('uses the injected rate as units of the target per unit of the source', () => {
    const fixed: FxRates = { getRate: (from, to) => (from === 'EUR' && to === 'USD' ? 1.1 : null) };
    expect(convertMoney({ amount: 10, currency: 'eur' }, 'usd', fixed)).toBeCloseTo(11);
    expect(convertMoney({ amount: 10, currency: 'USD' }, 'EUR', fixed)).toBeNull();
  });

  it('converts to and from the base and across two quoted currencies', () => {
    expect(convertMoney({ amount: 100, currency: 'EUR' }, 'USD', ECB)).toBeCloseTo(108);
    expect(convertMoney({ amount: 108, currency: 'USD' }, 'EUR', ECB)).toBeCloseTo(100);
    expect(convertMoney({ amount: 1.08, currency: 'USD' }, 'UZS', ECB)).toBeCloseTo(13_800);
  });

  it('refuses a missing, zero or non-finite rate', () => {
    expect(convertMoney({ amount: 1, currency: 'USD' }, 'EUR', null)).toBeNull();
    const broken = fxFromQuotes('EUR', { USD: 0, GBP: Number.NaN });
    expect(convertMoney({ amount: 1, currency: 'USD' }, 'EUR', broken)).toBeNull();
    expect(convertMoney({ amount: 1, currency: 'GBP' }, 'EUR', broken)).toBeNull();
    const negative: FxRates = { getRate: () => -2 };
    expect(convertMoney({ amount: 1, currency: 'USD' }, 'EUR', negative)).toBeNull();
  });
});
