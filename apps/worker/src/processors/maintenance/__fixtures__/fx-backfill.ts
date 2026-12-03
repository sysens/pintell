import { FixedClock, RecordingJobProducer, testContext } from '../../../testing/fakes.js';
import { storedZip } from '../../../testing/stored-zip.js';
import type { UsdRate } from '../../ingest/ecb-rates.js';
import { RatesFeed } from '../../ingest/rates-feed.js';
import { BackfillFxHandler } from '../backfill-fx.handler.js';
import { Pause } from '../fx-archives.js';
import type { DayCurrency, RatedDay } from '../fx-backfill-plan.js';
import { FxBackfillStore } from '../fx-backfill-store.js';

/** Fakes of the FX backfill's feed, store and pause, and a handler over them. */

export const HISTORY = [
  'Date,USD,JPY,RUB,',
  '2020-06-01,1.1136,119.82,77.0153,',
  '2019-03-15,1.1305,126.53,73.3210,',
  '2019-03-14,1.1317,126.31,74.0570,',
  '',
].join('\n');

/** A Central Bank archive row in its own shape (fields the parser ignores trimmed). */
export const cbu = (Ccy: string, Rate: string, Date: string) => ({ Ccy, Nominal: '1', Rate, Date });

/** The archive's answers: a day asked about answers with the day the rate was set. */
export const ARCHIVE: Readonly<Record<string, string>> = {
  '2019-03-15': JSON.stringify([
    cbu('USD', '8400.00', '14.03.2019'),
    cbu('EUR', '9500.00', '14.03.2019'),
    cbu('RUB', '128.00', '14.03.2019'),
    cbu('KZT', '22.10', '14.03.2019'),
  ]),
  '2019-03-16': JSON.stringify([
    cbu('USD', '8410.00', '15.03.2019'),
    cbu('KGS', '120.00', '15.03.2019'),
  ]),
  // Before September 2017 the Bank quoted no afghani, som or somoni.
  '2014-06-02': JSON.stringify([
    cbu('USD', '2290.00', '30.05.2014'),
    cbu('KZT', '12.50', '30.05.2014'),
  ]),
};

/** The National Bank of Tajikistan's table for `date`: somoni for `nominal` units of each. */
export function nbtTable(date: string, ...quotes: [string, string, string][]): string {
  const valutes = quotes.map(
    ([code, nominal, value]) =>
      `<Valute ID="1"><CharCode>${code}</CharCode><Nominal>${nominal}</Nominal><Name>${code}</Name><Value>${value}</Value></Valute>`,
  );
  return `<?xml version="1.0" encoding="utf-8" ?><ValCurs Date="${date}" name="Foreign Currency Market">${valutes.join('')}</ValCurs>`;
}

export class FakeFeed extends RatesFeed {
  /** Dates asked of the Central Bank of Uzbekistan, in order. */
  readonly asked: string[] = [];
  /** Dates asked of the National Bank of Tajikistan, in order. */
  readonly nbtAsked: string[] = [];
  /** The National Bank of Tajikistan's tables by date asked. */
  nbt: Record<string, string> = {};
  /** Failures to answer before the archive answers, per date. */
  failures = new Map<string, number>();

  constructor(private readonly archive: Readonly<Record<string, string>> = ARCHIVE) {
    super();
  }

  read(url: string): Promise<string> {
    const tajik = /export_xml\.php\?date=(\d{4}-\d{2}-\d{2})/.exec(url)?.[1];
    if (tajik !== undefined) {
      this.nbtAsked.push(tajik);
      return Promise.resolve(this.nbt[tajik] ?? '<html>Not found</html>');
    }
    const date = /\/all\/(\d{4}-\d{2}-\d{2})\/$/.exec(url)?.[1] ?? '';
    this.asked.push(date);
    const left = this.failures.get(date) ?? 0;
    if (left > 0) {
      this.failures.set(date, left - 1);
      return Promise.reject(new Error('cbu.uz answered 503'));
    }
    return Promise.resolve(this.archive[date] ?? '<html>Not found</html>');
  }

  readBytes(): Promise<Uint8Array> {
    return Promise.resolve(storedZip({ 'eurofxref-hist.csv': HISTORY }));
  }
}

export interface StoredRate {
  readonly unitsPerUsd: string;
  readonly source: string;
}

/** `fx_rates` as the store keeps it: a stored row is never replaced. */
export class MemoryStore extends FxBackfillStore {
  readonly rates = new Map<string, StoredRate>();

  constructor(private readonly awards: readonly DayCurrency[]) {
    super();
  }

  rate(currency: string, date: string): StoredRate | undefined {
    return this.rates.get(`${currency}:${date}`);
  }

  dayCurrencies(afterDate: string | undefined): Promise<DayCurrency[]> {
    return Promise.resolve(
      this.awards.filter((row) => afterDate === undefined || row.day > afterDate),
    );
  }

  centralBankDates(dates: readonly string[]): Promise<ReadonlySet<string>> {
    const stored = [...this.rates].flatMap(([key, rate]) =>
      rate.source === 'CBU' ? [key.slice(4)] : [],
    );
    return Promise.resolve(new Set(dates.filter((date) => stored.includes(date))));
  }

  ratedBetween(currencies: readonly string[], from: string, to: string): Promise<RatedDay[]> {
    return Promise.resolve(
      [...this.rates.keys()].flatMap((key) => {
        const [currency = '', date = ''] = key.split(':');
        return currencies.includes(currency) && date >= from && date <= to
          ? [{ currency, date }]
          : [];
      }),
    );
  }

  addMissing(date: string, rates: readonly UsdRate[], source: string): Promise<number> {
    const missing = rates.filter((rate) => this.rate(rate.currency, date) === undefined);
    for (const rate of missing) {
      this.rates.set(`${rate.currency}:${date}`, { unitsPerUsd: rate.unitsPerUsd, source });
    }
    return Promise.resolve(missing.length);
  }
}

export class NoPause extends Pause {
  readonly waits: number[] = [];

  wait(ms: number): Promise<void> {
    this.waits.push(ms);
    return Promise.resolve();
  }
}

export const AWARDS: readonly DayCurrency[] = [
  { day: '2019-03-15', currency: 'UZS' },
  { day: '2019-03-15', currency: 'EUR' },
  { day: '2019-03-16', currency: 'KGS' },
  { day: '2020-06-01', currency: 'EUR' },
  { day: '2021-01-05', currency: 'USD' },
];
export const CONTEXT = testContext({ queue: 'maintenance', name: 'backfill-fx' });
export const NOW = new Date('2026-12-02T20:00:00.000Z');

export function setUp(awards: readonly DayCurrency[] = AWARDS) {
  const [feed, store, jobs, pause] = [
    new FakeFeed(),
    new MemoryStore(awards),
    new RecordingJobProducer(),
    new NoPause(),
  ];
  const handler = new BackfillFxHandler(feed, store, jobs, new FixedClock(NOW), pause);
  const run = (payload: { afterDate?: string; limit?: number; continueUntilDone?: boolean } = {}) =>
    handler.handle({ limit: 100, continueUntilDone: false, ...payload }, CONTEXT);
  return { feed, store, jobs, pause, run };
}

