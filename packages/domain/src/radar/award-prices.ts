import type { RadarReason, RadarResult, RadarSeverity } from '@pintell/contracts';

import {
  awardDay,
  awardKey,
  distinctAwards,
  onePrice,
  plausible,
  printedPrices,
  type PrintedPrice,
} from './award-link.js';
import { awardQuote } from './award-radars.js';
import { currencyCode, inUsd, NEAR_RATE_DAYS, printedMoney, type MoneyAmount } from './fx.js';
import type { RadarAward, RadarInput } from './inputs.js';
import { clear, finding, notChecked, signal, type Facts } from './types.js';

/**
 * The award's prices against each other and against the published estimate.
 * Prices are read from the award text first: the stored row keeps one
 * currency for all of them. Prices in different currencies, or a contract
 * priced in several, are compared in US dollars at the rates of the award
 * date, and only with rates dated within a week of it (`no_fx_rate_on_date`
 * otherwise: rates are stored from August 2026, so most older awards).
 */

type Rates = Pick<RadarInput, 'usdRate'>;

/** Two prices in one currency, converted where they were not. */
interface Compared {
  readonly left: number;
  readonly right: number;
  readonly currency: string | null;
  /** The rates' date when the prices were converted to US dollars, else null. */
  readonly rateDate: string | null;
}

/**
 * What a finding says about conversion, always every key so a message can
 * select on `converted`: the prices as printed and the rates' date.
 */
function conversionFacts(
  rateDate: string | null,
  printed: Readonly<Record<string, readonly MoneyAmount[] | null>>,
): Facts {
  const facts: Record<string, string | boolean | null> = { converted: rateDate !== null, rateDate };
  for (const [key, price] of Object.entries(printed)) {
    facts[key] = rateDate === null || price === null ? null : printedMoney(price);
  }
  return facts;
}

/**
 * Two printed prices made comparable: as they are when both are one amount
 * in the same currency, else both in US dollars at rates near `date`.
 */
function comparable(
  left: readonly MoneyAmount[],
  right: readonly MoneyAmount[],
  date: string | null,
  rates: Rates,
): Compared | RadarReason {
  const [one, other] = [onePrice(left), onePrice(right)];
  if (one !== null && other !== null && one.currency === other.currency) {
    return { left: one.amount, right: other.amount, currency: one.currency, rateDate: null };
  }
  if (date === null) {
    return 'no_fx_rate_on_date';
  }
  const [leftUsd, rightUsd] = [
    inUsd(left, date, rates, NEAR_RATE_DAYS),
    inUsd(right, date, rates, NEAR_RATE_DAYS),
  ];
  if (leftUsd === 'no_rate' || rightUsd === 'no_rate') {
    return 'no_fx_rate';
  }
  if (typeof leftUsd === 'string' || typeof rightUsd === 'string') {
    return 'no_fx_rate_on_date';
  }
  return {
    left: leftUsd.usd,
    right: rightUsd.usd,
    currency: 'USD',
    // Both sides in dollars already cannot reach here: one at least has a rate.
    rateDate: leftUsd.rateDate ?? rightUsd.rateDate ?? date,
  };
}

function partsOf(price: PrintedPrice): readonly MoneyAmount[] | null {
  return price === 'several' ? null : price;
}

/** Uplifts that are a whole value-added tax rate: the evaluation excluded tax, the contract does not. */
const TAX_RATES = [0.1, 0.12, 0.14, 0.15, 0.16, 0.18, 0.2];

function taxLike(uplift: number): boolean {
  return TAX_RATES.some((rate) => Math.abs(uplift - rate) <= 0.005);
}

/**
 * A signed price that is a whole multiple of the evaluated one to the cent
 * reads as a recording error, not a price rise: three unrelated awards print
 * exactly twice (OP00279382 USD 463,958.19 → 927,916.38, OP00402829 and
 * OP00403498 in UZS). Shown for a person to check against the contract, never
 * counted as a rise.
 */
function wholeMultiple(evaluated: number, signed: number): number | null {
  const ratio = signed / evaluated;
  const whole = Math.round(ratio);
  return whole >= 2 && Math.abs(ratio - whole) <= 1e-4 ? whole : null;
}

/** Evaluated and signed price of one award in one currency, from the text first; null when not comparable. */
function pricePair(
  award: RadarAward,
  rates: Rates,
):
  | { evaluated: number; signed: number; currency: string | null; converted: Facts }
  | RadarReason
  | null {
  const text = printedPrices(award);
  if (text.evaluated !== null && text.signed !== null) {
    const [evaluated, signed] = [partsOf(text.evaluated), partsOf(text.signed)];
    if (evaluated === null || signed === null) {
      return 'inconsistent_prices';
    }
    const pair = comparable(evaluated, signed, awardDay(award), rates);
    if (typeof pair === 'string') {
      return pair;
    }
    const converted = conversionFacts(pair.rateDate, {
      evaluatedPrinted: evaluated,
      signedPrinted: signed,
    });
    return plausible(pair.left, pair.right)
      ? { evaluated: pair.left, signed: pair.right, currency: pair.currency, converted }
      : 'inconsistent_prices';
  }
  if (award.contractPrice === null || award.evaluatedPrice === null || award.evaluatedPrice <= 0) {
    return null;
  }
  return plausible(award.evaluatedPrice, award.contractPrice)
    ? {
        evaluated: award.evaluatedPrice,
        signed: award.contractPrice,
        currency: award.currency,
        converted: conversionFacts(null, { evaluatedPrinted: null, signedPrinted: null }),
      }
    : 'inconsistent_prices';
}

/**
 * Signed price above the evaluated price. The same percentage on several of
 * a buyer's contracts, or an uplift equal to a VAT rate, is tax left out of
 * the evaluation (TenderRadar's gold set: Moldova and Armenia at exactly 20%).
 */
export function priceAboveEvaluated(
  award: RadarAward,
  input: Pick<RadarInput, 'projectAwards' | 'usdRate'>,
): RadarResult {
  const code = 'price_above_evaluated';
  const pair = pricePair(award, input);
  if (pair === null) {
    return notChecked(code, 'no_prices');
  }
  if (typeof pair === 'string') {
    return notChecked(code, pair);
  }
  const uplift = pair.signed / pair.evaluated - 1;
  const facts = {
    evaluated: pair.evaluated,
    signed: pair.signed,
    currency: pair.currency,
    uplift: Math.round(uplift * 1000) / 1000,
    ...pair.converted,
  };
  if (uplift <= 0.05) {
    return clear(code, facts);
  }
  // Another award, not this one published again.
  const key = awardKey(award);
  const sameUplift = distinctAwards(input.projectAwards).filter((other) => {
    const twin = other.notice.id === award.notice.id || (key !== null && awardKey(other) === key);
    const otherPair = twin ? null : pricePair(other, input);
    return (
      otherPair !== null &&
      typeof otherPair !== 'string' &&
      Math.abs(otherPair.signed / otherPair.evaluated - 1 - uplift) <= 0.01
    );
  }).length;
  const proof = [awardQuote(award, ['Signed Contract price', 'Evaluated Bid Price'])];
  const multiple = wholeMultiple(pair.evaluated, pair.signed);
  if (multiple !== null) {
    return signal(code, [
      finding(
        'price_above_evaluated_multiple',
        'info',
        'human_check',
        { ...facts, multiple },
        proof,
      ),
    ]);
  }
  if (taxLike(uplift) || sameUplift >= 1) {
    return signal(code, [
      finding('price_above_evaluated_tax', 'low', 'inferred', { ...facts, sameUplift }, proof),
    ]);
  }
  const severity: RadarSeverity = uplift >= 0.25 ? 'high' : uplift >= 0.1 ? 'medium' : 'low';
  return signal(code, [finding('price_above_evaluated', severity, 'verified', facts, proof)]);
}

/**
 * The winning bid more than 20% above the published cost estimate (5.61:
 * "by a substantial margin"). The rule weighs the evaluated bid, so that is
 * the price compared; the signed price only where none was printed (direct
 * selection). Estimates usually exceed contract prices on Bank projects, so
 * this is unusual; a tender split into lots breaks the comparison, which is
 * why only the award's own estimate is used.
 */
export function priceAboveEstimate(award: RadarAward, input: RadarInput): RadarResult {
  const code = 'price_above_estimate';
  const estimate = input.estimates.get(award.notice.id) ?? input.estimates.get(input.notice.id);
  if (estimate === undefined) {
    return notChecked(code, 'no_estimate');
  }
  const text = printedPrices(award);
  const printedPrice = text.evaluated ?? text.signed;
  if (printedPrice === 'several') {
    return notChecked(code, 'inconsistent_prices');
  }
  const stored = award.evaluatedPrice ?? award.contractPrice;
  const price =
    printedPrice ??
    (stored === null || award.currency === null
      ? null
      : [{ currency: currencyCode(award.currency, awardDay(award)), amount: stored }]);
  const priceKind = (
    printedPrice === null ? award.evaluatedPrice !== null : text.evaluated !== null
  )
    ? 'evaluated'
    : 'signed';
  if (price === null) {
    return notChecked(code, 'no_prices');
  }
  const day = awardDay(award);
  const published = [{ currency: currencyCode(estimate.currency, day), amount: estimate.amount }];
  const pair = comparable(price, published, day, input);
  if (typeof pair === 'string') {
    return notChecked(code, pair);
  }
  if (!plausible(pair.left, pair.right)) {
    return notChecked(code, 'inconsistent_prices', { estimate: pair.right, price: pair.left });
  }
  const over = pair.left / pair.right - 1;
  const facts = {
    estimate: pair.right,
    price: pair.left,
    priceKind,
    currency: pair.currency,
    over: Math.round(over * 1000) / 1000,
    ...conversionFacts(pair.rateDate, { pricePrinted: price, estimatePrinted: published }),
  };
  if (over <= 0.2) {
    return clear(code, facts);
  }
  const label = priceKind === 'evaluated' ? 'Evaluated Bid Price' : 'Signed Contract price';
  return signal(code, [
    finding('price_above_estimate', over >= 0.5 ? 'medium' : 'low', 'verified', facts, [
      awardQuote(award, [label]),
    ]),
  ]);
}
