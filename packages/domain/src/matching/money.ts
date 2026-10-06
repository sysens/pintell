import type { Money, ProfileValue } from '@pintell/contracts';

import type { FxRates } from './types.js';

/**
 * The currency rule the compliance engine follows: amounts in different
 * currencies are never compared as plain numbers. They are converted through a
 * stated rate, or not compared at all — the legacy system compared a EUR
 * threshold with a USD portfolio and produced silent wrong verdicts.
 */

const currencyKey = (currency: string): string => currency.trim().toUpperCase();

/** `money` expressed in `currency`, or null when no usable rate connects the two. */
export function convertMoney(
  money: Money,
  currency: string,
  fx: FxRates | null | undefined,
): number | null {
  const from = currencyKey(money.currency);
  const to = currencyKey(currency);
  if (from === to) {
    return money.amount;
  }
  const rate = fx?.getRate(from, to) ?? null;
  return rate !== null && Number.isFinite(rate) && rate > 0 ? money.amount * rate : null;
}

/**
 * Rates from a table quoted the ECB way — one unit of `base` buys
 * `perBase[code]` units of `code` — which is how `fx_rates` stores the daily
 * reference rates. Cross rates go through the base.
 */
export function fxFromQuotes(base: string, perBase: Readonly<Record<string, number>>): FxRates {
  const baseKey = currencyKey(base);
  const quote = (currency: string): number | null => {
    if (currency === baseKey) {
      return 1;
    }
    const rate = perBase[currency];
    return rate !== undefined && Number.isFinite(rate) && rate > 0 ? rate : null;
  };
  return {
    getRate(from: string, to: string): number | null {
      const fromQuote = quote(currencyKey(from));
      const toQuote = quote(currencyKey(to));
      return fromQuote === null || toQuote === null ? null : toQuote / fromQuote;
    },
  };
}

/** A declared profile value when it is money; a bare number has no currency to compare in. */
export function asMoney(value: ProfileValue | undefined): Money | null {
  return typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Number.isFinite(value.amount)
    ? value
    : null;
}

export function asNumber(value: ProfileValue | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
