import { codeOfName } from './currency-names.js';
import { daysBetween } from './dates.js';
import type { RadarInput } from './inputs.js';

/** An amount in one currency, as a notice prints it. */
export interface MoneyAmount {
  readonly currency: string;
  readonly amount: number;
}

/**
 * How far a rate may lie from the day a price is converted for a comparison
 * of a few per cent: a week covers the reference rates' weekends and holiday
 * closures. Daily rates are stored from August 2026, earlier ones only for
 * the days `backfill-fx` found a rate for, so an older award without one is
 * not compared at all rather than at a rate years apart (the soum lost half
 * its value against the dollar in September 2017).
 */
export const NEAR_RATE_DAYS = 7;

/**
 * Belarus replaced the rouble on 1 July 2016, 10,000 BYR for 1 BYN; notices
 * kept printing "BYR" for the new rouble (OP00061358: evaluated BYR 87,610,
 * signed BYN 87,610.00). World Bank awards in "BYR" average 5.07bn before
 * that day and 129,000 after (production, 3 December 2026).
 */
const BYN_SINCE = '2016-07-01';

/**
 * A currency code as the checks compare it: upper case, a name the World
 * Bank prints instead of a code read as its ISO code ("Kyrgyzstan Som" is
 * KGS, currency-names.ts), and an old code a notice prints for today's
 * currency read as today's: "RUR" for the rouble (OP00104472: evaluated RUB
 * 33,130,770, signed RUR 33,130,770), and "BYR" for the Belarusian rouble on
 * a price dated after its redenomination (`date`, the award's day; without
 * it "BYR" stays the old rouble). Stored rows keep the currency as printed.
 */
export function currencyCode(currency: string, date?: string | null): string {
  const printed = currency.trim().toUpperCase().replace(/\s+/gu, ' ');
  const code = codeOfName(printed) ?? printed;
  if (code === 'BYR' && date !== undefined && date !== null && date >= BYN_SINCE) {
    return 'BYN';
  }
  return code === 'RUR' ? 'RUB' : code;
}

/** The parts' currencies and amounts as printed: `USD 9,526,957.95; UZS 20,732,732,614.47`. */
export function printedMoney(parts: readonly MoneyAmount[]): string {
  return parts
    .map(
      (part) =>
        `${part.currency} ${part.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
    )
    .join('; ');
}

/**
 * The parts' total in US dollars at the rates of `date`. With `nearDays`,
 * every rate must be dated that close to `date`; without it, the nearest
 * stored rate is taken, which is right only for an order of magnitude (the
 * US$ 100k and 1m thresholds). `no_rate` when a part's currency has no
 * rate, `far_rate` when its rate is further away than `nearDays`.
 * `rateDate` is the date of the rate farthest from `date`, null when every
 * part is in dollars.
 */
export function inUsd(
  parts: readonly MoneyAmount[],
  date: string,
  input: Pick<RadarInput, 'usdRate'>,
  nearDays: number | null,
): { readonly usd: number; readonly rateDate: string | null } | 'no_rate' | 'far_rate' {
  if (parts.length === 0) {
    return 'no_rate';
  }
  let usd = 0;
  let rateDate: string | null = null;
  let farthest = -1;
  for (const part of parts) {
    const currency = currencyCode(part.currency, date);
    if (currency === 'USD') {
      usd += part.amount;
      continue;
    }
    const rate = input.usdRate(currency, date);
    const distance = rate === null ? null : daysBetween(date, rate.date);
    if (rate === null || distance === null) {
      return 'no_rate';
    }
    if (nearDays !== null && Math.abs(distance) > nearDays) {
      return 'far_rate';
    }
    usd += part.amount * rate.usdPerUnit;
    if (Math.abs(distance) > farthest) {
      farthest = Math.abs(distance);
      rateDate = rate.date;
    }
  }
  return { usd, rateDate };
}

/** The currencies a price's conversion needs, upper-cased. */
export function currenciesOf(parts: readonly MoneyAmount[]): string[] {
  return parts.map((part) => currencyCode(part.currency));
}
