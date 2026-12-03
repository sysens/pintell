/**
 * ECB euro foreign exchange reference rates (R8: money in different
 * currencies is compared only through a stated rate).
 *
 * The feed quotes how many units of each currency one euro buys, published
 * around 16:00 CET on TARGET business days. `fx_rates` stores units per US
 * dollar instead, because the project amounts the product compares against
 * are published in USD. The conversion is a cross rate through the euro:
 *
 *   unitsPerUsd(C)   = perEuro(C) / perEuro(USD)
 *   unitsPerUsd(EUR) = 1 / perEuro(USD)
 *   unitsPerUsd(USD) = 1
 *
 * computed in exact decimal arithmetic and rounded half-up to the column's
 * ten decimal places, so a stored rate never carries binary-float noise.
 */

export const ECB_DAILY_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
/** The last 90 business days, for a requested past date. */
export const ECB_HISTORY_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml';
export const ECB_SOURCE = 'ECB';

/** fx_rates.units_per_usd is numeric(20, 10). */
const PLACES = 10;

/** The feed was not what the ECB publishes; nothing from it is stored. */
export class EcbFormatError extends Error {
  override readonly name = 'EcbFormatError';
}

export interface EcbDay {
  /** `YYYY-MM-DD`. */
  readonly date: string;
  /** Decimal strings exactly as published, keyed by ISO code. */
  readonly perEuro: ReadonlyMap<string, string>;
}

export interface UsdRate {
  readonly currency: string;
  /** Decimal string with ten places. */
  readonly unitsPerUsd: string;
}

/** One day of a central bank's rates as units per US dollar. */
export interface DayRates {
  /** `YYYY-MM-DD`: the day the bank's answer is dated. */
  readonly date: string;
  readonly rates: readonly UsdRate[];
}

const DAY_BLOCK = /<Cube\s+time=(['"])(\d{4}-\d{2}-\d{2})\1\s*>([\s\S]*?)<\/Cube>/g;
const RATE = /<Cube\s+currency=(['"])([A-Z]{3})\1\s+rate=(['"])(\d{1,10}(?:\.\d{1,10})?)\3\s*\/>/g;
const ANY_CUBE = /<Cube\b/g;

/**
 * Parses the feed strictly: every day block must consist of rate lines only,
 * each currency once, a positive rate, and a USD quote (the cross rate needs
 * it). Anything else throws — a half-read feed must not leave half a day of
 * rates behind.
 */
export function parseEcbRates(xml: string): EcbDay[] {
  if (!xml.includes('eurofxref') || !xml.includes('<Cube')) {
    throw new EcbFormatError('response is not an ECB reference-rate feed');
  }
  const days: EcbDay[] = [];
  for (const block of xml.matchAll(DAY_BLOCK)) {
    const date = block[2] ?? '';
    const body = block[3] ?? '';
    const perEuro = new Map<string, string>();
    for (const rate of body.matchAll(RATE)) {
      const currency = rate[2] ?? '';
      const value = rate[4] ?? '';
      if (perEuro.has(currency)) {
        throw new EcbFormatError(`${date}: ${currency} quoted twice`);
      }
      if (!/[1-9]/.test(value)) {
        throw new EcbFormatError(`${date}: ${currency} has a zero rate`);
      }
      perEuro.set(currency, value);
    }
    const cubes = body.match(ANY_CUBE)?.length ?? 0;
    if (cubes !== perEuro.size) {
      throw new EcbFormatError(`${date}: ${cubes - perEuro.size} rate line(s) could not be read`);
    }
    if (!perEuro.has('USD')) {
      throw new EcbFormatError(`${date}: no USD quote to convert through`);
    }
    days.push({ date, perEuro });
  }
  if (days.length === 0) {
    throw new EcbFormatError('feed carries no dated rates');
  }
  return days.sort((left, right) => (left.date < right.date ? 1 : -1));
}

function scaled(value: string): { readonly digits: bigint; readonly scale: number } {
  const [whole = '0', fraction = ''] = value.split('.');
  return { digits: BigInt(`${whole}${fraction}`), scale: fraction.length };
}

/** `numerator / denominator` of two positive decimal strings, rounded half-up to `PLACES`. */
export function divideDecimal(numerator: string, denominator: string): string {
  const top = scaled(numerator);
  const bottom = scaled(denominator);
  if (bottom.digits === 0n) {
    throw new RangeError('division by zero');
  }
  const twice =
    (2n * top.digits * 10n ** BigInt(bottom.scale + PLACES)) /
    (bottom.digits * 10n ** BigInt(top.scale));
  const rounded = (twice + 1n) / 2n;
  const text = rounded.toString().padStart(PLACES + 1, '0');
  return `${text.slice(0, -PLACES)}.${text.slice(-PLACES)}`;
}

/** The product of two positive decimal strings, exactly. */
export function multiplyDecimal(left: string, right: string): string {
  const [one, other] = [scaled(left), scaled(right)];
  const scale = one.scale + other.scale;
  const digits = (one.digits * other.digits).toString().padStart(scale + 1, '0');
  return scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

/** One day's quotes as units per USD, EUR and USD included. */
export function toUnitsPerUsd(day: EcbDay): UsdRate[] {
  const usd = day.perEuro.get('USD');
  if (usd === undefined) {
    throw new EcbFormatError(`${day.date}: no USD quote to convert through`);
  }
  const rates: UsdRate[] = [
    { currency: 'EUR', unitsPerUsd: divideDecimal('1', usd) },
    { currency: 'USD', unitsPerUsd: divideDecimal('1', '1') },
  ];
  for (const [currency, perEuro] of day.perEuro) {
    if (currency !== 'USD') {
      rates.push({ currency, unitsPerUsd: divideDecimal(perEuro, usd) });
    }
  }
  return rates;
}
