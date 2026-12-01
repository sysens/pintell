import type { RadarResult, RadarSeverity } from '@pintell/contracts';

import { plausible, printedPrices } from './award-link.js';
import { awardQuote } from './award-radars.js';
import type { RadarAward, RadarInput } from './inputs.js';
import { clear, finding, notChecked, signal } from './types.js';

/**
 * The award's prices against each other and against the published estimate.
 * Prices are read from the award text first: the stored row keeps one
 * currency for all of them.
 */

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
):
  | { evaluated: number; signed: number; currency: string | null }
  | 'currency_mismatch'
  | 'inconsistent_prices'
  | null {
  const text = printedPrices(award);
  if (text.evaluated !== null && text.signed !== null) {
    if (text.evaluated.currency !== text.signed.currency) {
      return 'currency_mismatch';
    }
    return plausible(text.evaluated.amount, text.signed.amount)
      ? {
          evaluated: text.evaluated.amount,
          signed: text.signed.amount,
          currency: text.signed.currency,
        }
      : 'inconsistent_prices';
  }
  if (award.contractPrice === null || award.evaluatedPrice === null || award.evaluatedPrice <= 0) {
    return null;
  }
  return plausible(award.evaluatedPrice, award.contractPrice)
    ? { evaluated: award.evaluatedPrice, signed: award.contractPrice, currency: award.currency }
    : 'inconsistent_prices';
}

/**
 * Signed price above the evaluated price. The same percentage on several of
 * a buyer's contracts, or an uplift equal to a VAT rate, is tax left out of
 * the evaluation (TenderRadar's gold set: Moldova and Armenia at exactly 20%).
 */
export function priceAboveEvaluated(
  award: RadarAward,
  projectAwards: readonly RadarAward[],
): RadarResult {
  const code = 'price_above_evaluated';
  const pair = pricePair(award);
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
  };
  if (uplift <= 0.05) {
    return clear(code, facts);
  }
  const sameUplift = projectAwards.filter((other) => {
    const otherPair = other.notice.id === award.notice.id ? null : pricePair(other);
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
  const stored = award.evaluatedPrice ?? award.contractPrice;
  const price = printedPrice?.amount ?? stored;
  const currency = printedPrice?.currency ?? award.currency;
  const priceKind = (
    printedPrice === null ? award.evaluatedPrice !== null : text.evaluated !== null
  )
    ? 'evaluated'
    : 'signed';
  if (price === null || currency === null) {
    return notChecked(code, 'no_prices');
  }
  if (estimate.currency.toUpperCase() !== currency.toUpperCase()) {
    return notChecked(code, 'currency_mismatch');
  }
  if (!plausible(price, estimate.amount)) {
    return notChecked(code, 'inconsistent_prices', { estimate: estimate.amount, price });
  }
  const over = price / estimate.amount - 1;
  const facts = {
    estimate: estimate.amount,
    price,
    priceKind,
    currency,
    over: Math.round(over * 1000) / 1000,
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
