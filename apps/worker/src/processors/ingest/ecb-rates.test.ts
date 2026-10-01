import { describe, expect, it } from 'vitest';

import { divideDecimal, EcbFormatError, parseEcbRates, toUnitsPerUsd } from './ecb-rates.js';

const envelope = (cubes: string): string => `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">
  <gesmes:subject>Reference rates</gesmes:subject>
  <Cube>${cubes}</Cube>
</gesmes:Envelope>`;

const DAILY = envelope(`
    <Cube time='2026-09-23'>
      <Cube currency='USD' rate='1.0800'/>
      <Cube currency='JPY' rate='162.00'/>
      <Cube currency='GBP' rate='0.8640'/>
    </Cube>`);

describe('parseEcbRates', () => {
  it('reads each dated block with its quotes as published', () => {
    const [day] = parseEcbRates(DAILY);
    expect(day?.date).toBe('2026-09-23');
    expect(Object.fromEntries(day?.perEuro ?? [])).toEqual({
      USD: '1.0800',
      JPY: '162.00',
      GBP: '0.8640',
    });
  });

  it('orders a history newest first', () => {
    const history = envelope(`
      <Cube time="2026-09-22"><Cube currency="USD" rate="1.07"/></Cube>
      <Cube time="2026-09-23"><Cube currency="USD" rate="1.08"/></Cube>`);
    expect(parseEcbRates(history).map((day) => day.date)).toEqual(['2026-09-23', '2026-09-22']);
  });

  it('refuses anything that is not the ECB feed', () => {
    expect(() => parseEcbRates('<html>Service unavailable</html>')).toThrow(EcbFormatError);
    expect(() => parseEcbRates(envelope(''))).toThrow(/no dated rates/);
  });

  it('refuses a day with an unreadable line, a duplicate, a zero rate or no USD quote', () => {
    const day = (lines: string) => envelope(`<Cube time='2026-09-23'>${lines}</Cube>`);
    expect(() =>
      parseEcbRates(day(`<Cube currency='USD' rate='1.08'/><Cube currency='JPY' rate='n/a'/>`)),
    ).toThrow(/could not be read/);
    expect(() =>
      parseEcbRates(day(`<Cube currency='USD' rate='1.08'/><Cube currency='USD' rate='1.09'/>`)),
    ).toThrow(/quoted twice/);
    expect(() => parseEcbRates(day(`<Cube currency='USD' rate='0.000'/>`))).toThrow(/zero rate/);
    expect(() => parseEcbRates(day(`<Cube currency='GBP' rate='0.86'/>`))).toThrow(/no USD/);
  });
});

describe('toUnitsPerUsd', () => {
  it('converts euro quotes into units per US dollar through the euro cross rate', () => {
    const [day] = parseEcbRates(DAILY);
    if (day === undefined) {
      throw new Error('fixture has a day');
    }
    const rates = Object.fromEntries(
      toUnitsPerUsd(day).map((rate) => [rate.currency, rate.unitsPerUsd]),
    );
    expect(rates).toEqual({
      EUR: '0.9259259259',
      USD: '1.0000000000',
      JPY: '150.0000000000',
      GBP: '0.8000000000',
    });
  });
});

describe('divideDecimal', () => {
  it('divides exactly and rounds half up to ten places', () => {
    expect(divideDecimal('1', '3')).toBe('0.3333333333');
    expect(divideDecimal('2', '3')).toBe('0.6666666667');
    expect(divideDecimal('162.00', '1.0800')).toBe('150.0000000000');
    expect(divideDecimal('0.1', '0.3')).toBe('0.3333333333');
  });

  it('refuses a zero divisor', () => {
    expect(() => divideDecimal('1', '0.000')).toThrow(RangeError);
  });
});
