import { describe, expect, it } from 'vitest';

import { storedZip } from '../../testing/stored-zip.js';
import { cbuArchiveUrl } from './cbu-rates.js';
import { ecbHistoryCsv, parseEcbHistoryCsv } from './ecb-history.js';
import { EcbFormatError, toUnitsPerUsd } from './ecb-rates.js';

/** The history's own shape (eurofxref-hist.csv as read on 2026-12-02, columns trimmed). */
const HISTORY = [
  'Date,USD,JPY,CYP,RUB,',
  '2026-12-02,1.0856,175.17,N/A,N/A,',
  '2022-02-28,1.1240,129.28,N/A,117.2010,',
  '2008-01-02,1.4717,163.33,0.5853,35.9750,',
  '',
].join('\n');

describe('parseEcbHistoryCsv', () => {
  const days = parseEcbHistoryCsv(HISTORY);

  it('reads every day oldest first, each currency it quoted that day as published', () => {
    expect(days.map((day) => day.date)).toEqual(['2008-01-02', '2022-02-28', '2026-12-02']);
    expect(Object.fromEntries(days[0]?.perEuro ?? [])).toEqual({
      USD: '1.4717',
      JPY: '163.33',
      CYP: '0.5853',
      RUB: '35.9750',
    });
  });

  it('leaves out a currency the ECB did not quote that day', () => {
    expect([...(days[2]?.perEuro.keys() ?? [])]).toEqual(['USD', 'JPY']);
  });

  it('converts a historical day like a daily one', () => {
    const day = days[1];
    if (day === undefined) {
      throw new Error('fixture has the day');
    }
    const rates = Object.fromEntries(
      toUnitsPerUsd(day).map((rate) => [rate.currency, rate.unitsPerUsd]),
    );
    expect(rates).toEqual({
      EUR: '0.8896797153',
      USD: '1.0000000000',
      JPY: '115.0177935943',
      RUB: '104.2713523132',
    });
  });

  it('accepts Windows line endings', () => {
    expect(parseEcbHistoryCsv(HISTORY.replaceAll('\n', '\r\n'))).toHaveLength(3);
  });

  it('refuses a file it cannot trust, whole', () => {
    const history = (...rows: string[]) => ['Date,USD,JPY,', ...rows].join('\n');
    expect(() => parseEcbHistoryCsv('<html>Service unavailable</html>')).toThrow(EcbFormatError);
    expect(() => parseEcbHistoryCsv('Date,JPY,\n2026-12-02,175.17,')).toThrow(/not the ECB/);
    expect(() => parseEcbHistoryCsv('Date,USD,USD,\n2026-12-02,1,1,')).toThrow(/twice/);
    expect(() => parseEcbHistoryCsv(history())).toThrow(/no dated rates/);
    expect(() => parseEcbHistoryCsv(history('2026-12-02,1.0856,'))).toThrow(/2 rates/);
    expect(() => parseEcbHistoryCsv(history('02.12.2026,1.0856,175.17,'))).toThrow(/2 rates/);
    expect(() => parseEcbHistoryCsv(history('2026-12-02,1.0856,175.17'))).toThrow(/comma/);
    expect(() => parseEcbHistoryCsv(history('2026-12-02,N/A,175.17,'))).toThrow(/no USD/);
    expect(() => parseEcbHistoryCsv(history('2026-12-02,1.0856,0.00,'))).toThrow(/JPY rate/);
    expect(() => parseEcbHistoryCsv(history('2026-12-02,1.0856,1,75,'))).toThrow(/2 rates/);
    expect(() =>
      parseEcbHistoryCsv(history('2026-12-02,1.0856,175.17,', '2026-12-02,1.0856,175.17,')),
    ).toThrow(/twice/);
  });
});

describe('ecbHistoryCsv', () => {
  it('reads the CSV out of the archive', () => {
    expect(ecbHistoryCsv(storedZip({ 'eurofxref-hist.csv': HISTORY }))).toBe(HISTORY);
  });

  it('refuses an archive without it, or bytes that are no archive', () => {
    expect(() => ecbHistoryCsv(storedZip({ 'readme.txt': 'moved' }))).toThrow(/no eurofxref/);
    expect(() => ecbHistoryCsv(new TextEncoder().encode('<html>'))).toThrow(EcbFormatError);
  });
});

describe('cbuArchiveUrl', () => {
  it("names one date's page of every currency", () => {
    expect(cbuArchiveUrl('2025-02-28')).toBe(
      'https://cbu.uz/uz/arkhiv-kursov-valyut/json/all/2025-02-28/',
    );
    expect(() => cbuArchiveUrl('2025-02-28/../x')).toThrow(RangeError);
  });
});
