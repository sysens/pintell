import { findZipEntry, listZipEntries, readZipEntry } from '@pintell/documents/archive';

import { type EcbDay, EcbFormatError } from './ecb-rates.js';

/**
 * The ECB's reference rates since 4 January 1999, every currency it has ever
 * quoted, as one zipped CSV (verified 2026-12-02: 644 kB zipped, 1.9 MB
 * inside, one row per TARGET day, newest first):
 *
 *   Date,USD,JPY,BGN,CYP,…,ZAR,
 *   2026-12-02,1.0856,175.17,N/A,N/A,…,18.9029,
 *
 * `N/A` where the ECB did not quote the currency that day (the Cyprus pound
 * after the euro, the rouble since March 2022). The full XML history is ten
 * times the size for the same numbers.
 */
export const ECB_FULL_HISTORY_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip';
const CSV_NAME = 'eurofxref-hist.csv';
/** The CSV grows ~70 kB a year; a bigger file inside is not the history. */
const MAX_CSV_BYTES = 16 * 1024 * 1024;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCY = /^[A-Z]{3}$/;
const RATE = /^\d{1,10}(?:\.\d{1,10})?$/;
const NOT_QUOTED = 'N/A';

/** The CSV inside the downloaded archive. */
export function ecbHistoryCsv(zip: Uint8Array): string {
  const entries = listZipEntries(zip);
  const entry = entries === null ? undefined : findZipEntry(entries, CSV_NAME);
  if (entry === undefined) {
    throw new EcbFormatError(`archive holds no ${CSV_NAME}`);
  }
  const read = readZipEntry(zip, entry, MAX_CSV_BYTES);
  if (!read.ok) {
    throw new EcbFormatError(`${CSV_NAME} could not be read: ${read.reason}`);
  }
  return read.data.toString('utf8');
}

/** Cells of one line; every line ends with a comma, so the last cell is empty. */
function cells(line: string, at: number): string[] {
  const values = line.split(',');
  if (values.pop() !== '') {
    throw new EcbFormatError(`line ${at}: does not end with a comma`);
  }
  return values;
}

/**
 * Parses the history as strictly as the daily feed: a header of ISO codes,
 * then rows of a date and one cell per currency, each a positive rate or
 * `N/A`, a USD quote on every day. Anything else throws, so a truncated or
 * reshaped file stores nothing. Oldest day first.
 */
export function parseEcbHistoryCsv(csv: string): EcbDay[] {
  const lines = csv.split(/\r?\n/u).filter((line) => line !== '');
  const [header, ...rows] = lines;
  const columns = header === undefined ? [] : cells(header, 1);
  const currencies = columns.slice(1);
  if (columns[0] !== 'Date' || !currencies.includes('USD')) {
    throw new EcbFormatError('not the ECB reference-rate history');
  }
  if (
    new Set(currencies).size !== currencies.length ||
    !currencies.every((c) => CURRENCY.test(c))
  ) {
    throw new EcbFormatError('header names a currency twice or not as an ISO code');
  }
  const days = rows.map((line, index): EcbDay => {
    const at = index + 2;
    const [date = '', ...values] = cells(line, at);
    if (!DATE.test(date) || values.length !== currencies.length) {
      throw new EcbFormatError(`line ${at}: not a date and ${currencies.length} rates`);
    }
    const perEuro = new Map<string, string>();
    values.forEach((value, column) => {
      if (value === NOT_QUOTED) {
        return;
      }
      if (!RATE.test(value) || !/[1-9]/.test(value)) {
        throw new EcbFormatError(`${date}: ${currencies[column] ?? '?'} rate "${value}"`);
      }
      perEuro.set(currencies[column] ?? '', value);
    });
    if (!perEuro.has('USD')) {
      throw new EcbFormatError(`${date}: no USD quote to convert through`);
    }
    return { date, perEuro };
  });
  if (days.length === 0) {
    throw new EcbFormatError('history carries no dated rates');
  }
  const sorted = days.sort((left, right) => left.date.localeCompare(right.date));
  if (sorted.some((day, index) => index > 0 && sorted[index - 1]?.date === day.date)) {
    throw new EcbFormatError('a day is listed twice');
  }
  return sorted;
}
