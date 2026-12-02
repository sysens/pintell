import { z } from 'zod';

import { divideDecimal, type UsdRate } from './ecb-rates.js';

/**
 * The Central Bank of Uzbekistan's official exchange rates — the second rate
 * source, for the currencies of the region the ECB does not quote (UZS, KZT,
 * KGS, TJS, TMT, AZN, GEL, AMD, AED, RUB): a vendor declaring its turnover in
 * soum or tenge was otherwise always `unknown` against a dollar threshold.
 *
 * The feed (verified 2026-09-29) is a JSON array, one object per currency:
 * `{"Ccy":"KZT","Nominal":"1","Rate":"26.78","Date":"29.09.2026",…}` — `Rate`
 * soum for `Nominal` units of the currency (IDR, IRR and VND are quoted per
 * 10). `fx_rates` stores units per US dollar, so every rate is a cross rate
 * through the soum, in exact decimal arithmetic:
 *
 *   unitsPerUsd(UZS) = soumPerUsd
 *   unitsPerUsd(C)   = soumPerUsd × Nominal(C) / Rate(C)
 */
export const CBU_DAILY_URL = 'https://cbu.uz/uz/arkhiv-kursov-valyut/json/';
export const CBU_SOURCE = 'CBU';
/**
 * A currency the ECB quoted this recently is the ECB's; the Central Bank
 * fills only the rest (the ECB stopped quoting RUB in March 2022).
 */
export const REFERENCE_WINDOW_DAYS = 14;

/**
 * Every currency's rate in effect on `date` (`YYYY-MM-DD`), in the daily
 * feed's shape. Each row carries the day the Bank set it: a weekend or a day
 * the rate was not reset answers with an earlier date (verified 2026-12-02:
 * 2025-03-01 answers 28.02.2025, 2016-06-15 answers 14.06.2016). The Bank
 * quotes the region's currencies only from September 2017 (KGS, KZT, TJS)
 * and May 2018 (AMD, AZN, MDL); before that the soum and some twenty others.
 */
export function cbuArchiveUrl(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new RangeError(`not a date: ${date}`);
  }
  return `${CBU_DAILY_URL}all/${date}/`;
}

/** The feed was not what the Central Bank publishes; nothing from it is stored. */
export class CbuFormatError extends Error {
  override readonly name = 'CbuFormatError';
}

const rowSchema = z.object({
  Ccy: z.string().regex(/^[A-Z]{3}$/),
  Nominal: z.string().regex(/^[1-9]\d{0,5}$/),
  Rate: z.string().regex(/^\d{1,12}(?:\.\d{1,10})?$/),
  Date: z.string().regex(/^\d{2}\.\d{2}\.\d{4}$/),
});
type CbuRow = z.infer<typeof rowSchema>;
const feedSchema = z.array(rowSchema).min(1);

export interface CbuDay {
  /** `YYYY-MM-DD`. */
  readonly date: string;
  readonly rates: readonly UsdRate[];
}

function isoDate(written: string): string {
  const [day = '', month = '', year = ''] = written.split('.');
  return `${year}-${month}-${day}`;
}

/** The product of two positive decimal strings, exactly. */
function multiplyDecimal(left: string, right: string): string {
  const parts = (value: string): [bigint, number] => {
    const [whole = '0', fraction = ''] = value.split('.');
    return [BigInt(`${whole}${fraction}`), fraction.length];
  };
  const [leftDigits, leftScale] = parts(left);
  const [rightDigits, rightScale] = parts(right);
  const scale = leftScale + rightScale;
  const digits = (leftDigits * rightDigits).toString().padStart(scale + 1, '0');
  return scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

/**
 * Parses the feed strictly — a row that does not parse, a currency quoted
 * twice, a zero rate or a missing dollar rate throws, so half a feed is never
 * stored — and converts the day's rates to units per US dollar. Rows dated
 * other than the dollar's are left out rather than mixed into its day.
 */
export function parseCbuRates(body: string): CbuDay {
  let parsed: ReturnType<typeof feedSchema.safeParse>;
  try {
    parsed = feedSchema.safeParse(JSON.parse(body));
  } catch {
    throw new CbuFormatError('response is not JSON');
  }
  if (!parsed.success) {
    throw new CbuFormatError('response is not a Central Bank rate feed');
  }
  const rows = new Map<string, CbuRow>();
  for (const row of parsed.data) {
    if (rows.has(row.Ccy)) {
      throw new CbuFormatError(`${row.Ccy} quoted twice`);
    }
    if (!/[1-9]/.test(row.Rate)) {
      throw new CbuFormatError(`${row.Ccy} has a zero rate`);
    }
    rows.set(row.Ccy, row);
  }
  const usd = rows.get('USD');
  if (usd === undefined) {
    throw new CbuFormatError('no USD rate to convert through');
  }
  const soumPerUsd = divideDecimal(usd.Rate, usd.Nominal);
  const rates: UsdRate[] = [{ currency: 'UZS', unitsPerUsd: soumPerUsd }];
  for (const row of rows.values()) {
    if (row.Ccy === 'USD' || row.Ccy === 'UZS' || row.Date !== usd.Date) {
      continue;
    }
    rates.push({
      currency: row.Ccy,
      unitsPerUsd: divideDecimal(multiplyDecimal(soumPerUsd, row.Nominal), row.Rate),
    });
  }
  return { date: isoDate(usd.Date), rates };
}
