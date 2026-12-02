import { describe, expect, it } from 'vitest';

import { moneyParts, priceOf, singlePart } from './award-money.js';

describe('money parts of a printed price', () => {
  it('reads every currency of a contract priced in several (OP00101687)', () => {
    expect(moneyParts('AMD 658,639,773.67; EUR 2,046,265.35; USD 2,533,119.29')).toEqual([
      { currency: 'AMD', amount: '658639773.67' },
      { currency: 'EUR', amount: '2046265.35' },
      { currency: 'USD', amount: '2533119.29' },
    ]);
    expect(moneyParts(': USD 344,375.00 KGS 2,182,800.00')).toEqual([
      { currency: 'USD', amount: '344375.00' },
      { currency: 'KGS', amount: '2182800.00' },
    ]);
  });

  it('stops at the first thing that is not a part', () => {
    expect(moneyParts('USD 414460.55 Signed Contract price UZS 5330000000.00')).toEqual([
      { currency: 'USD', amount: '414460.55' },
    ]);
    expect(moneyParts('USD')).toEqual([]);
    expect(moneyParts('336,109.00')).toEqual([]);
    // Beyond numeric(18, 2): a parse artefact, not a price.
    expect(moneyParts('UZS 12345678901234567.00')).toEqual([]);
  });

  it('collapses echoes and refuses one currency printed with different amounts', () => {
    const echo = moneyParts('UZS 384500000.00; UZS 384500000.00; UZS 384500000.00');
    expect(priceOf(echo)).toEqual([{ currency: 'UZS', amount: '384500000.00' }]);
    expect(priceOf(moneyParts('KGS 3948000.00; KGS 3625800.00'))).toBeNull();
    const mixed = moneyParts('USD 9,526,957.95; UZS 20,732,732,614.47');
    expect(priceOf(mixed)).toHaveLength(2);
    expect(singlePart(mixed)).toBeNull();
    expect(singlePart(echo)).toEqual({ currency: 'UZS', amount: '384500000.00' });
  });
});
