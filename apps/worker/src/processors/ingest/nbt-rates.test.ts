import { describe, expect, it } from 'vitest';

import { nbtArchiveUrl, NbtFormatError, parseNbtRates } from './nbt-rates.js';

const valute = (code: string, nominal: string, value: string) => `
<Valute ID="1">
   <CharCode>${code}</CharCode>
   <Nominal>${nominal}</Nominal>
   <Name>${code} name</Name>
   <Value>${value}</Value>
</Valute>`;

/** The archive's own shape (export_xml.php for 2012-12-19, currencies trimmed). */
const table = (...valutes: string[]) => `<?xml version="1.0" encoding="utf-8" ?>
<ValCurs Date="2012-12-19" name="Foreign Currency Market">${valutes.join('')}
</ValCurs>`;

const ANSWER = table(
  valute('USD', '1', '4.7707'),
  valute('AFN', '10', '0.9103'),
  valute('AMD', '100', '1.1712'),
  valute('KGS', '10', '1.0078'),
  valute('BYR', '100', '0.0559'),
);

describe('parseNbtRates', () => {
  const day = parseNbtRates(ANSWER);
  const rate = (currency: string) =>
    day.rates.find((entry) => entry.currency === currency)?.unitsPerUsd;

  it('dates the table as the Bank does and quotes the somoni per dollar', () => {
    expect(day.date).toBe('2012-12-19');
    expect(rate('TJS')).toBe('4.7707000000');
    expect(rate('USD')).toBeUndefined();
  });

  it('crosses every currency through the somoni, honouring its nominal', () => {
    // 4.7707 somoni a dollar; 0.9103 somoni for 10 afghani: 52.41 afghani a dollar.
    expect(rate('AFN')).toBe('52.4079973635');
    expect(rate('AMD')).toBe('407.3343579235');
    expect(rate('KGS')).toBe('47.3377654296');
    expect(rate('BYR')).toBe('8534.3470483005');
  });

  it('takes a currency listed twice with the same numbers once (2012 and 2013 tables)', () => {
    const twice = parseNbtRates(
      table(
        valute('USD', '1', '4.7707'),
        valute('AMD', '100', '1.1712'),
        valute('AMD', '100', '1.1712'),
      ),
    );
    expect(twice.rates.filter((entry) => entry.currency === 'AMD')).toEqual([
      { currency: 'AMD', unitsPerUsd: '407.3343579235' },
    ]);
  });

  it('reads a decimal comma as a point (the first day of BYN, 2016-07-01)', () => {
    const comma = parseNbtRates(table(valute('USD', '1', '7.8680'), valute('BYN', '1', '3,9236')));
    expect(comma.rates.find((entry) => entry.currency === 'BYN')?.unitsPerUsd).toBe('2.0053012540');
  });

  it('refuses an answer it cannot trust, whole', () => {
    expect(() => parseNbtRates('<html>Not found</html>')).toThrow(NbtFormatError);
    expect(() => parseNbtRates(table(valute('AFN', '10', '0.9103')))).toThrow('no USD');
    expect(() =>
      parseNbtRates(table(valute('USD', '1', '4.77'), valute('USD', '1', '4.78'))),
    ).toThrow('quoted twice, differently');
    expect(() => parseNbtRates(table(valute('USD', '1', '0.0000')))).toThrow('zero rate');
    expect(() => parseNbtRates(table(valute('USD', '1', '4,770,7')))).toThrow('could not be read');
    expect(() => parseNbtRates(table(valute('USD', '1', '4.7707'), '<Valute ID="2">'))).toThrow(
      'not closed',
    );
  });
});

describe('nbtArchiveUrl', () => {
  it("names one date's table", () => {
    expect(nbtArchiveUrl('2014-06-02')).toBe(
      'https://nbt.tj/en/kurs/export_xml.php?date=2014-06-02&export=xmlout',
    );
    expect(() => nbtArchiveUrl('2014-06-02&x=1')).toThrow(RangeError);
  });
});
