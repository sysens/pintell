import { currencyKey, type FxRates } from './money.js';

/**
 * Exchange rates as `fx_rates` stores them — units of a currency per US
 * dollar, each with the day it was published (the ECB for the currencies it
 * quotes, the Central Bank of Uzbekistan for the region's) — with a staleness
 * guard.
 *
 * A rate older than `maxAgeDays` is still known, but a verdict resting on it
 * would move with every day nobody refreshed it: the comparison is `unknown`
 * with reason `stale_rate` instead, and the date of every rate used is kept in
 * the trace, so "converted at 12,650 UZS per dollar" can be checked against
 * the day it was true.
 */
export interface DatedQuote {
  /** Units of the currency one US dollar buys. */
  readonly unitsPerUsd: number;
  /** `YYYY-MM-DD`. */
  readonly date: string;
}

/**
 * Seven days: longer than any gap in the daily reference rates (a weekend
 * with a holiday on either side), short enough that a stopped refresh job
 * shows in verdicts within a week.
 */
export const FX_MAX_AGE_DAYS = 7;

const DAY_MS = 86_400_000;

function usable(quote: DatedQuote | undefined): quote is DatedQuote {
  return quote !== undefined && Number.isFinite(quote.unitsPerUsd) && quote.unitsPerUsd > 0;
}

/** The older of two ISO dates; null when neither is known. */
function older(left: string | null, right: string | null): string | null {
  if (left === null) {
    return right;
  }
  if (right === null) {
    return left;
  }
  return left < right ? left : right;
}

export function datedFxRates(
  quotes: Readonly<Record<string, DatedQuote>>,
  asOf: Date,
  maxAgeDays: number = FX_MAX_AGE_DAYS,
): FxRates {
  // The dollar is the base: it needs no rate, and its own row's date says nothing.
  const quote = (currency: string): { rate: number; date: string | null } | null => {
    const code = currencyKey(currency);
    if (code === 'USD') {
      return { rate: 1, date: null };
    }
    const found = Object.hasOwn(quotes, code) ? quotes[code] : undefined;
    return usable(found) ? { rate: found.unitsPerUsd, date: found.date } : null;
  };
  const oldest = new Date(asOf.getTime() - maxAgeDays * DAY_MS).toISOString().slice(0, 10);
  const rateDate = (from: string, to: string): string | null => {
    const left = quote(from);
    const right = quote(to);
    return left === null || right === null ? null : older(left.date, right.date);
  };
  return {
    getRate(from, to) {
      const left = quote(from);
      const right = quote(to);
      return left === null || right === null ? null : right.rate / left.rate;
    },
    rateDate,
    isStale(from, to) {
      const date = rateDate(from, to);
      return date !== null && date < oldest;
    },
  };
}
