import { describe, expect, it } from 'vitest';

import { CbuFormatError, parseCbuRates } from './cbu-rates.js';

/** Rows in the Central Bank's own shape (the feed as read on 2026-09-29, names trimmed). */
const row = (Ccy: string, Rate: string, Nominal = '1', Date = '29.09.2026') => ({
  id: 1,
  Code: '000',
  Ccy,
  CcyNm_EN: Ccy,
  Nominal,
  Rate,
  Diff: '0',
  Date,
});

const FEED = JSON.stringify([
  row('USD', '11806.97'),
  row('EUR', '13430.43'),
  row('KZT', '26.78'),
  row('VND', '4.55', '10'),
  row('RUB', '139.86', '1', '28.09.2026'),
]);

describe('parseCbuRates', () => {
  const day = parseCbuRates(FEED);
  const rate = (currency: string) =>
    day.rates.find((entry) => entry.currency === currency)?.unitsPerUsd;

  it('dates the day by the dollar rate and quotes the soum per dollar', () => {
    expect(day.date).toBe('2026-09-29');
    expect(rate('UZS')).toBe('11806.9700000000');
  });

  it('crosses every currency through the soum, honouring its nominal', () => {
    // 11806.97 / 26.78 tenge per dollar; VND is quoted per 10 units.
    expect(rate('KZT')).toBe('440.8876026886');
    expect(rate('VND')).toBe('25949.3846153846');
    expect(rate('USD')).toBeUndefined();
  });

  it('leaves out a row dated other than the dollar', () => {
    expect(rate('RUB')).toBeUndefined();
  });

  it('refuses a feed it cannot trust, whole', () => {
    expect(() => parseCbuRates('<html>')).toThrow(CbuFormatError);
    expect(() => parseCbuRates(JSON.stringify([row('EUR', '13430.43')]))).toThrow('no USD rate');
    expect(() => parseCbuRates(JSON.stringify([row('USD', '1'), row('USD', '2')]))).toThrow(
      'quoted twice',
    );
    expect(() => parseCbuRates(JSON.stringify([row('USD', '0.00')]))).toThrow('zero rate');
  });
});
