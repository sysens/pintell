import { describe, expect, it } from 'vitest';

import { award, bidder, input } from './__fixtures__/inputs.js';
import { awardCurrencies, awardUsd } from './award-link.js';
import { priceAboveEstimate, priceAboveEvaluated } from './award-prices.js';
import { currencyCode } from './fx.js';
import type { FxRate } from './inputs.js';

describe('currencyCode', () => {
  it('reads a currency the World Bank prints by name as its ISO code', () => {
    expect(currencyCode('Kyrgyzstan Som')).toBe('KGS');
    expect(currencyCode('United States Dollars')).toBe('USD');
    expect(currencyCode('ARMENIAN DRAM')).toBe('AMD');
    expect(currencyCode('Afghani')).toBe('AFN');
    expect(currencyCode('Belarussian Ruble')).toBe('BYN');
    expect(currencyCode(' Uzbekistan  Sum ')).toBe('UZS');
    expect(currencyCode('New Azerbaijanian Manat')).toBe('AZN');
  });

  it('takes the code a name is printed with', () => {
    expect(currencyCode('United States Dollars (USD)')).toBe('USD');
    expect(currencyCode('Armenian Dram (AMD)')).toBe('AMD');
  });

  it('keeps codes, the old rouble rule, and names it does not know', () => {
    expect(currencyCode('uzs')).toBe('UZS');
    expect(currencyCode('RUR')).toBe('RUB');
    expect(currencyCode('Russian Ruble')).toBe('RUB');
    expect(currencyCode('Ghana Cedi')).toBe('GHANA CEDI');
  });
});

/**
 * A Small Assignment award (OP00058561): the text prints "Price: Currency:
 * Amount:", which the radar does not read, so the stored row is compared.
 */
const SMALL_ASSIGNMENT = (() => {
  const base = award('OP00058561', [bidder('Individual Consultant', { currency: null })], {
    currency: 'Kyrgyzstan Som',
    evaluatedPrice: null,
    contractPrice: 390_000,
    awardDate: '2018-09-11',
  });
  return {
    ...base,
    notice: {
      ...base.notice,
      bodyText:
        'Awarded Firm/Individual: Individual Consultant Country: Kyrgyz Republic Price: Currency: Amount: Kyrgyzstan Som (Kyrgyzstan Som) 390,000.00',
    },
  };
})();

/** The Central Bank of Uzbekistan's cross rate for 11 September 2018: 68.65 som a dollar. */
const KGS_RATE = (currency: string): FxRate | null =>
  currency === 'KGS' ? { usdPerUnit: 1 / 68.65, date: '2018-09-11' } : null;

describe('an award priced by currency name', () => {
  it('reads the rate of the coded currency', () => {
    expect(awardCurrencies(SMALL_ASSIGNMENT)).toEqual(['KGS']);
    expect(Math.round(awardUsd(SMALL_ASSIGNMENT, input({ usdRate: KGS_RATE })) ?? 0)).toBe(5_681);
  });

  it('is weighed against an estimate in dollars', () => {
    const estimates = new Map([['OP00058561', { amount: 5_000, currency: 'USD' }]]);
    const result = priceAboveEstimate(SMALL_ASSIGNMENT, input({ estimates, usdRate: KGS_RATE }));
    expect(result).toMatchObject({
      outcome: 'clear',
      checked: { currency: 'USD', converted: true },
    });
  });
});

describe('the Belarusian rouble', () => {
  it('reads "BYR" on a price dated after the 2016 redenomination as BYN', () => {
    expect(currencyCode('BYR', '2018-06-20')).toBe('BYN');
    expect(currencyCode('byr', '2016-07-01')).toBe('BYN');
    expect(currencyCode('BYR', '2016-06-30')).toBe('BYR');
    expect(currencyCode('BYR')).toBe('BYR');
    expect(currencyCode('BYR', null)).toBe('BYR');
  });

  it('compares "BYR" and "BYN" of one amount as one currency (OP00061358)', () => {
    const base = award('OP00061358', [bidder('IT-SERVICE', { currency: 'BYR' })], {
      currency: 'BYR',
      awardDate: '2018-06-20',
    });
    const both = {
      ...base,
      notice: {
        ...base.notice,
        bodyText:
          'Awarded Bidder(s):. IT-SERVICE. Evaluated Bid Price BYR 87,610. Signed Contract price BYN 87,610.00. Evaluated Bidder(s):. RIVAL',
      },
    };
    expect(awardCurrencies(both)).toEqual(['BYN']);
    expect(priceAboveEvaluated(both, input({ usdRate: () => null }))).toMatchObject({
      outcome: 'clear',
      checked: { currency: 'BYN', uplift: 0, converted: false },
    });
  });
});
