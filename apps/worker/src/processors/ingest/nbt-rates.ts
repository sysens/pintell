import { type DayRates, divideDecimal, multiplyDecimal, type UsdRate } from './ecb-rates.js';

/**
 * The National Bank of Tajikistan's official rates — the third source, for
 * the region's currencies on days neither the ECB nor the Central Bank of
 * Uzbekistan quoted them. The Bank quotes some forty currencies every day,
 * the neighbours' among them (AFN, AMD, AZN, BYR then BYN, KGS, KZT, MDL,
 * UZS), back to 2009 at least; the Central Bank of Uzbekistan quotes the
 * region's only from September 2017, and Da Afghanistan Bank's own archive
 * starts in 2019. The archive answers one date as XML (verified 2026-12-04):
 *
 *   <ValCurs Date="2012-12-19" name="Foreign Currency Market">
 *   <Valute ID="971"><CharCode>AFN</CharCode><Nominal>10</Nominal>
 *     <Name>Afghani</Name><Value>0.9103</Value></Valute>
 *
 * `Value` somoni for `Nominal` units. A weekend answers with its own date and
 * Friday's rates; a date before the archive answers with today's (2006-05-10
 * answers 2026-12-04), which the backfill refuses as dated after the day it
 * asked about. `fx_rates` stores units per US dollar, cross rates through the
 * somoni in exact decimal arithmetic:
 *
 *   unitsPerUsd(TJS) = somoniPerUsd
 *   unitsPerUsd(C)   = somoniPerUsd × Nominal(C) / Value(C)
 */
export const NBT_SOURCE = 'NBT';
const NBT_ARCHIVE_URL = 'https://nbt.tj/en/kurs/export_xml.php';

/** The answer was not the Bank's rate table; nothing from it is stored. */
export class NbtFormatError extends Error {
  override readonly name = 'NbtFormatError';
}

/** Every currency's rate set for `date` (`YYYY-MM-DD`). */
export function nbtArchiveUrl(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new RangeError(`not a date: ${date}`);
  }
  return `${NBT_ARCHIVE_URL}?date=${date}&export=xmlout`;
}

const DAY = /<ValCurs\s+Date="(\d{4}-\d{2}-\d{2})"/u;
const VALUTE = /<Valute\b[^>]*>([\s\S]*?)<\/Valute>/gu;
const ANY_VALUTE = /<Valute\b/gu;
const CODE = /^[A-Z]{3}$/u;
const NOMINAL = /^[1-9]\d{0,5}$/u;
/**
 * A decimal point or, once, a comma: the 2016-07-01 table prints the first day's BYN as
 * "3,9236". No value reaches a thousand somoni, so a comma is never a thousands mark.
 */
const VALUE = /^\d{1,12}(?:[.,]\d{1,10})?$/u;

function field(block: string, name: string): string {
  return new RegExp(`<${name}>([^<]*)</${name}>`, 'u').exec(block)?.[1]?.trim() ?? '';
}

/**
 * Parses the answer strictly — a currency block that does not parse, a
 * currency quoted twice with different numbers, a zero rate or no dollar
 * rate throws, so half a table is never stored — and converts it to units
 * per US dollar.
 */
export function parseNbtRates(xml: string): DayRates {
  const date = DAY.exec(xml)?.[1];
  if (date === undefined) {
    throw new NbtFormatError('answer is not the National Bank of Tajikistan rate table');
  }
  const quotes = new Map<string, { readonly nominal: string; readonly value: string }>();
  let blocks = 0;
  for (const block of xml.matchAll(VALUTE)) {
    blocks += 1;
    const body = block[1] ?? '';
    const [code, nominal, written] = [
      field(body, 'CharCode'),
      field(body, 'Nominal'),
      field(body, 'Value'),
    ];
    if (!CODE.test(code) || !NOMINAL.test(nominal) || !VALUE.test(written)) {
      throw new NbtFormatError(`${date}: a currency line could not be read (${code || '?'})`);
    }
    const value = written.replace(',', '.');
    const earlier = quotes.get(code);
    // The 2012-2013 tables list AUD and AMD twice (IDs "036" and "36"), the same numbers.
    if (earlier !== undefined && (earlier.nominal !== nominal || earlier.value !== value)) {
      throw new NbtFormatError(`${date}: ${code} quoted twice, differently`);
    }
    if (!/[1-9]/u.test(value)) {
      throw new NbtFormatError(`${date}: ${code} has a zero rate`);
    }
    quotes.set(code, { nominal, value });
  }
  if ((xml.match(ANY_VALUTE)?.length ?? 0) !== blocks) {
    throw new NbtFormatError(`${date}: a currency block is not closed`);
  }
  const usd = quotes.get('USD');
  if (usd === undefined) {
    throw new NbtFormatError(`${date}: no USD rate to convert through`);
  }
  const somoniPerUsd = divideDecimal(usd.value, usd.nominal);
  const rates: UsdRate[] = [{ currency: 'TJS', unitsPerUsd: somoniPerUsd }];
  for (const [currency, quote] of quotes) {
    if (currency !== 'USD' && currency !== 'TJS') {
      rates.push({
        currency,
        unitsPerUsd: divideDecimal(multiplyDecimal(somoniPerUsd, quote.nominal), quote.value),
      });
    }
  }
  return { date, rates };
}
