import { describe, expect, it } from 'vitest';

import { award, bidder, input } from './__fixtures__/inputs.js';
import { awardCurrencies, awardUsd, printedPrices } from './award-link.js';
import { priceAboveEstimate, priceAboveEvaluated } from './award-prices.js';
import { lowestBidNotAwarded } from './award-radars.js';
import type { FxRate } from './inputs.js';

/** An award whose text prints the winner's block as given (the radar reads prices from it). */
function printed(id: string, block: string, awardDate = '2019-12-25') {
  const base = award(id, [bidder('SINOHYDRO CORPORATION LIMITED')], {
    currency: 'UZS',
    evaluatedPrice: null,
    contractPrice: null,
    awardDate,
  });
  return {
    ...base,
    notice: {
      ...base.notice,
      bodyText: `Awarded Bidder(s):. ${block}. Evaluated Bidder(s):. RIVAL`,
    },
  };
}

/** The Central Bank of Uzbekistan's rate for 24 December 2019, 9,516.37 soum, dated as given. */
function rates(date: string): (currency: string) => FxRate | null {
  return (currency) => (currency === 'UZS' ? { usdPerUnit: 1 / 9_516.37, date } : null);
}

const SINOHYDRO =
  'Bid Price at Opening. UZS 103,663,626,810.00. Evaluated Bid Price. UZS 94,239,627,770.40. Signed Contract price. USD 9,526,957.95; UZS 20,732,732,614.47';

describe('prices in several currencies', () => {
  it('reads every part of a contract priced in dollars and soum (OP00082726)', () => {
    expect(printedPrices(printed('OP00082726', SINOHYDRO))).toEqual({
      evaluated: [{ currency: 'UZS', amount: 94_239_627_770.4 }],
      signed: [
        { currency: 'USD', amount: 9_526_957.95 },
        { currency: 'UZS', amount: 20_732_732_614.47 },
      ],
    });
  });

  it('compares the two in dollars at rates of the award date, and states it', () => {
    const result = priceAboveEvaluated(
      printed('OP00082726', SINOHYDRO),
      input({ usdRate: rates('2019-12-24') }),
    );
    // 94.24bn soum is US$ 9.90m; 9.53m dollars and 20.73bn soum are US$ 11.71m: 18% more,
    // the size of a tax rate.
    expect(result).toMatchObject({ outcome: 'signal', severity: 'low' });
    expect(result.findings[0]?.kind).toBe('price_above_evaluated_tax');
    expect(result.findings[0]?.facts).toMatchObject({
      currency: 'USD',
      uplift: 0.182,
      converted: true,
      rateDate: '2019-12-24',
      evaluatedPrinted: 'UZS 94,239,627,770.4',
      signedPrinted: 'USD 9,526,957.95; UZS 20,732,732,614.47',
    });
  });

  it('does not compare them at a rate from another year', () => {
    const result = priceAboveEvaluated(
      printed('OP00082726', SINOHYDRO),
      input({ usdRate: rates('2026-10-01') }),
    );
    expect(result).toMatchObject({ outcome: 'not_checked', reason: 'no_fx_rate_on_date' });
  });

  it('keeps one-currency comparisons as they were, unconverted', () => {
    const plain = printed(
      'OP00293883',
      'Evaluated Bid Price. AMD 459076050.00. Signed Contract price. AMD 459076050.00',
    );
    expect(priceAboveEvaluated(plain, input({ usdRate: () => null }))).toMatchObject({
      outcome: 'clear',
      checked: { currency: 'AMD', converted: false, rateDate: null, signedPrinted: null },
    });
  });

  it('refuses a contract field listing several bids in one currency (OP00201449)', () => {
    const listed = printed(
      'OP00201449',
      'Evaluated Bid Price. KGS 3625800.00. Signed Contract price. KGS 3948000.00; KGS 3625800.00',
    );
    // Version 1 of the rules read KGS 3,948,000 — the rejected bid — as a 9% rise.
    expect(priceAboveEvaluated(listed, input())).toMatchObject({
      outcome: 'not_checked',
      reason: 'inconsistent_prices',
    });
  });

  it('weighs a bid in soum against an estimate in dollars at the award date', () => {
    const bid = printed('OP00353889', 'Evaluated Bid Price. UZS 5,330,000,000.00', '2025-02-28');
    const estimates = new Map([['OP00353889', { amount: 300_000, currency: 'USD' }]]);
    // The Central Bank's rate for 28 February 2025: 12,877.37 soum.
    const near = input({
      estimates,
      usdRate: () => ({ usdPerUnit: 1 / 12_877.37, date: '2025-02-28' }),
    });
    const result = priceAboveEstimate(bid, near);
    expect(result).toMatchObject({ outcome: 'signal', severity: 'low' });
    expect(result.findings[0]?.facts).toMatchObject({
      currency: 'USD',
      estimate: 300_000,
      over: 0.38,
      converted: true,
      pricePrinted: 'UZS 5,330,000,000',
      estimatePrinted: 'USD 300,000',
    });
    const far = input({
      estimates,
      usdRate: () => ({ usdPerUnit: 1 / 12_100, date: '2026-10-01' }),
    });
    expect(priceAboveEstimate(bid, far)).toMatchObject({
      outcome: 'not_checked',
      reason: 'no_fx_rate_on_date',
    });
  });

  it('adds every part to the dollar size of a contract, at whatever rate is stored', () => {
    const usd = awardUsd(printed('OP00082726', SINOHYDRO), input({ usdRate: rates('2026-10-01') }));
    expect(Math.round(usd ?? 0)).toBe(11_705_597);
    expect(awardCurrencies(printed('OP00082726', SINOHYDRO))).toEqual(['USD', 'UZS']);
  });

  it('does not set a winner evaluated in two currencies against rivals evaluated in one', () => {
    const both = {
      ...printed('OP00024701', 'Evaluated Bid Price. USD 344,375.00; KGS 2,182,800.00'),
      bidders: [
        bidder('SOFTLINE'),
        bidder('LOGIC OJSC', { role: 'evaluated', price: 300_000, currency: 'USD' }),
      ],
    };
    expect(lowestBidNotAwarded(both)).toMatchObject({
      outcome: 'not_checked',
      reason: 'currency_mismatch',
    });
  });

  it('passes over a cheaper bid the notice also lists as rejected (OP00019668)', () => {
    const listed = award(
      'OP00019668',
      [
        bidder('TOJIKGIDROELECTROMONTAJ', { price: 1_393_847.15 }),
        bidder('LaserIDENT GmbH', { role: 'evaluated', price: 839_920.9, currency: 'USD' }),
        bidder('Tavono 2011', { role: 'evaluated', price: 1_505_425.64, currency: 'USD' }),
        bidder('LaserIDENT GmbH', { role: 'rejected', price: 839_920.9, currency: 'EUR' }),
      ],
      { evaluatedPrice: 1_393_847.15, contractPrice: 1_393_847.15 },
    );
    expect(lowestBidNotAwarded(listed)).toMatchObject({
      outcome: 'clear',
      checked: { evaluated: 1 },
    });
  });

  it('reads the old rouble code as the rouble of today (OP00104472)', () => {
    const roubles = printed(
      'OP00104472',
      'Final Evaluation Price. RUB 33130770.00. Signed Contract Price. RUR 33,130,770.00',
      '2020-11-09',
    );
    expect(priceAboveEvaluated(roubles, input({ usdRate: () => null }))).toMatchObject({
      outcome: 'clear',
      checked: { currency: 'RUB', uplift: 0, converted: false },
    });
  });
});
