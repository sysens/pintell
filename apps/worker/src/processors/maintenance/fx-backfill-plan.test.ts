import { describe, expect, it } from 'vitest';

import type { EcbDay } from '../ingest/ecb-rates.js';
import { EcbHistory, neededDays, notQuotedByEcb, RatedDays } from './fx-backfill-plan.js';

const day = (date: string, ...currencies: string[]): EcbDay => ({
  date,
  perEuro: new Map(['USD', ...currencies].map((currency) => [currency, '1.5'])),
});

describe('neededDays', () => {
  it('keeps the days priced in a currency other than the dollar, oldest first', () => {
    expect(
      neededDays([
        { day: '2019-03-15', currency: 'UZS' },
        { day: '2015-07-01', currency: 'eur ' },
        { day: '2019-03-15', currency: 'USD' },
        { day: '2019-03-15', currency: 'KGS' },
        { day: '2012-01-10', currency: 'USD' },
      ]),
    ).toEqual([
      { date: '2015-07-01', currencies: ['EUR'] },
      { date: '2019-03-15', currencies: ['KGS', 'UZS'] },
    ]);
  });

  it('reads codes and printed names as the radar does and leaves out what it never looks up', () => {
    expect(
      neededDays([
        { day: '2011-06-01', currency: 'RUR' },
        { day: '2015-06-15', currency: 'Kyrgyzstan Som' },
        { day: '2016-01-04', currency: 'United States Dollars' },
        { day: '2016-01-05', currency: 'Ghana Cedi' },
        { day: '2016-02-30', currency: 'EUR' },
        { day: '2018-06-20', currency: 'BYR' },
      ]),
    ).toEqual([
      { date: '2011-06-01', currencies: ['RUB'] },
      { date: '2015-06-15', currencies: ['KGS'] },
      { date: '2018-06-20', currencies: ['BYN'] },
    ]);
  });
});

describe('EcbHistory', () => {
  const history = new EcbHistory([
    day('2022-02-25', 'RUB', 'JPY'),
    day('2022-02-28', 'RUB', 'JPY'),
    day('2022-03-01', 'JPY'),
    day('2022-03-25', 'JPY'),
  ]);

  it('finds the day in force: the latest published on or before the date', () => {
    expect(history.dayOn('2022-02-28')?.date).toBe('2022-02-28');
    expect(history.dayOn('2022-02-27')?.date).toBe('2022-02-25');
    expect(history.dayOn('2022-03-04')?.date).toBe('2022-03-01');
  });

  it('finds none before the history or past the reference window', () => {
    expect(history.dayOn('2022-02-24')).toBeNull();
    expect(history.dayOn('2022-03-15')?.date).toBe('2022-03-01');
    expect(history.dayOn('2022-03-16')).toBeNull();
  });

  it('knows which currencies the ECB quoted in the two weeks before', () => {
    expect([...history.quotedNear('2022-03-10')].sort()).toEqual(['EUR', 'JPY', 'RUB', 'USD']);
    expect([...history.quotedNear('2022-03-15')].sort()).toEqual(['EUR', 'JPY', 'USD']);
    expect([...history.quotedNear('2022-02-01')].sort()).toEqual(['EUR', 'USD']);
  });

  it('leaves to the central banks only the currencies the ECB did not quote', () => {
    const needed = (date: string, ...currencies: string[]) => ({ date, currencies });
    expect(notQuotedByEcb(needed('2022-03-02', 'EUR', 'JPY'), history)).toEqual([]);
    expect(notQuotedByEcb(needed('2022-03-02', 'RUB'), history)).toEqual([]);
    expect(notQuotedByEcb(needed('2022-03-25', 'RUB'), history)).toEqual(['RUB']);
    expect(notQuotedByEcb(needed('2022-03-02', 'JPY', 'UZS'), history)).toEqual(['UZS']);
  });
});

describe('RatedDays', () => {
  const rated = new RatedDays([
    { currency: 'KGS', date: '2016-07-12' },
    { currency: 'AMD', date: '2016-07-25' },
  ]);

  it('takes a rate dated within a week on or before the day, as the radar does', () => {
    expect(rated.near('KGS', '2016-07-19')).toBe(true);
    expect(rated.near('KGS', '2016-07-20')).toBe(false);
    expect(rated.near('KGS', '2016-07-11')).toBe(false);
    expect(rated.near('AMD', '2016-07-19')).toBe(false);
    expect(rated.near('AFN', '2016-07-19')).toBe(false);
  });

  it('counts what the batch adds', () => {
    rated.add('2016-07-18', ['AMD', 'AFN']);
    expect(rated.near('AMD', '2016-07-19')).toBe(true);
    expect(rated.near('AFN', '2016-07-25')).toBe(true);
  });
});
