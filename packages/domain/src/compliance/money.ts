import type { Money } from '@pintell/contracts';

import {
  decimalFromNumber,
  divideRounded,
  scaledToString,
  toScaledInteger,
  type Decimal,
} from './decimal.js';

/**
 * Money in integer minor units, and conversion between currencies.
 *
 * Rewrite decision R8: the legacy engine compared a EUR threshold with a USD
 * portfolio as bare numbers. Here amounts in different currencies meet only
 * through an explicit rate, and without one the verdict is `unknown` with
 * reason `currency_mismatch` — never a silent wrong answer.
 */

/**
 * Exchange rates, injected by the caller (the API reads `fx_rates`). A rate is
 * how many units of `to` one unit of `from` buys. Return null when no rate is
 * known; the engine then reports the comparison as undecidable.
 */
export interface FxRates {
  getRate(from: string, to: string): number | null;
  /**
   * The publication date (`YYYY-MM-DD`) of the older of the quotes behind the
   * rate, when the rates are dated; null when not known.
   */
  rateDate?(from: string, to: string): string | null;
  /** The rate exists but is older than a verdict may rest on (`stale_rate`). */
  isStale?(from: string, to: string): boolean;
}

/** A rate that was applied to reach a verdict, kept in the trace so it can be checked. */
export interface FxConversion {
  readonly from: string;
  readonly to: string;
  readonly rate: number;
  /** The day the rate was published (`YYYY-MM-DD`); null when the rates carry no date. */
  readonly date: string | null;
}

/** ISO 4217 currencies without minor units; every other code not listed below has two. */
const ZERO_DIGIT = new Set([
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'ISK',
  'JPY',
  'KMF',
  'KRW',
  'PYG',
  'RWF',
  'UGX',
  'UYI',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);
const THREE_DIGIT = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND']);

/**
 * Minor-unit digits of a currency. A fixed table rather than `Intl`, so a
 * verdict cannot change with the ICU data a Node build happens to carry.
 */
export function minorDigits(currency: string): number {
  if (ZERO_DIGIT.has(currency)) {
    return 0;
  }
  return THREE_DIGIT.has(currency) ? 3 : 2;
}

/** Upper-cased and trimmed, the form currency codes are compared in. */
export function currencyKey(currency: string): string {
  return currency.trim().toUpperCase();
}

const CURRENCY_CODE_RE = /^[A-Z]{3}$/;

/** Whether a unit string names a currency (an upper-case ISO 4217-shaped code). */
export function isCurrencyCode(unit: string | undefined): unit is string {
  return unit !== undefined && CURRENCY_CODE_RE.test(unit.trim());
}

/** An amount in minor units of its currency, or null when the amount is not finite. */
export function toMinorUnits(money: Money): { currency: string; minor: bigint } | null {
  const amount = decimalFromNumber(money.amount);
  if (amount === null) {
    return null;
  }
  const currency = currencyKey(money.currency);
  return { currency, minor: toScaledInteger(amount, minorDigits(currency)) };
}

export function decimalToMinor(amount: Decimal, currency: string): bigint {
  return toScaledInteger(amount, minorDigits(currency));
}

/** Minor units back to a display amount. Never feed the result into a comparison. */
export function minorToMoney(minor: bigint, currency: string): Money {
  return { amount: Number(scaledToString(minor, minorDigits(currency))), currency };
}

/** The usable rate from `from` to `to`, or null when none is known or it is not positive. */
export function usableRate(fx: FxRates | null, from: string, to: string): number | null {
  if (fx === null) {
    return null;
  }
  const rate = fx.getRate(from, to);
  return rate !== null && Number.isFinite(rate) && rate > 0 ? rate : null;
}

/**
 * Converts minor units of `from` into minor units of `to` at `rate`, rounding
 * half away from zero once, at the end, so no intermediate float is involved.
 */
export function convertMinor(minor: bigint, from: string, to: string, rate: number): bigint {
  const exact = decimalFromNumber(rate);
  if (exact === null) {
    throw new RangeError(`Exchange rate ${from}->${to} is not a finite number`);
  }
  const shift = minorDigits(to) - minorDigits(from);
  const numerator = minor * exact.units * 10n ** BigInt(Math.max(shift, 0));
  const denominator = 10n ** BigInt(exact.scale + Math.max(-shift, 0));
  return divideRounded(numerator, denominator);
}
