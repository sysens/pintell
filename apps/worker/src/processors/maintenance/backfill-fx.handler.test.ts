import { describe, expect, it } from 'vitest';

import { FixedClock, RecordingJobProducer, testContext } from '../../testing/fakes.js';
import { storedZip } from '../../testing/stored-zip.js';
import type { UsdRate } from '../ingest/ecb-rates.js';
import { RatesFeed } from '../ingest/rates-feed.js';
import { BackfillFxHandler, Pause } from './backfill-fx.handler.js';
import type { DayCurrency } from './fx-backfill-plan.js';
import { FxBackfillStore } from './fx-backfill-store.js';

const HISTORY = [
  'Date,USD,JPY,RUB,',
  '2020-06-01,1.1136,119.82,77.0153,',
  '2019-03-15,1.1305,126.53,73.3210,',
  '2019-03-14,1.1317,126.31,74.0570,',
  '',
].join('\n');

/** A Central Bank archive row in its own shape (fields the parser ignores trimmed). */
const cbu = (Ccy: string, Rate: string, Date: string) => ({ Ccy, Nominal: '1', Rate, Date });

/** The archive's answers: a day asked about answers with the day the rate was set. */
const ARCHIVE: Readonly<Record<string, string>> = {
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
};

class FakeFeed extends RatesFeed {
  readonly asked: string[] = [];
  /** Failures to answer before the archive answers, per date. */
  failures = new Map<string, number>();

  constructor(private readonly archive: Readonly<Record<string, string>> = ARCHIVE) {
    super();
  }

  read(url: string): Promise<string> {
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

interface StoredRate {
  readonly unitsPerUsd: string;
  readonly source: string;
}

/** `fx_rates` as the store keeps it: a stored row is never replaced. */
class MemoryStore extends FxBackfillStore {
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

  addMissing(date: string, rates: readonly UsdRate[], source: string): Promise<number> {
    const missing = rates.filter((rate) => this.rate(rate.currency, date) === undefined);
    for (const rate of missing) {
      this.rates.set(`${rate.currency}:${date}`, { unitsPerUsd: rate.unitsPerUsd, source });
    }
    return Promise.resolve(missing.length);
  }
}

class NoPause extends Pause {
  readonly waits: number[] = [];

  wait(ms: number): Promise<void> {
    this.waits.push(ms);
    return Promise.resolve();
  }
}

const AWARDS: readonly DayCurrency[] = [
  { day: '2019-03-15', currency: 'UZS' },
  { day: '2019-03-15', currency: 'EUR' },
  { day: '2019-03-16', currency: 'KGS' },
  { day: '2020-06-01', currency: 'EUR' },
  { day: '2021-01-05', currency: 'USD' },
];
const CONTEXT = testContext({ queue: 'maintenance', name: 'backfill-fx' });
const NOW = new Date('2026-12-02T20:00:00.000Z');

function setUp(awards: readonly DayCurrency[] = AWARDS) {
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

describe('BackfillFxHandler', () => {
  it("stores the ECB day in force on every day an award's prices need converting", async () => {
    const { store, run } = setUp();
    const result = await run();
    expect(result).toMatchObject({ from: '2019-03-15', to: '2020-06-01', days: 3 });
    expect(result.ecb).toEqual({ days: 2, added: 8, none: 0 });
    expect(store.rate('EUR', '2019-03-15')).toEqual({ unitsPerUsd: '0.8845643521', source: 'ECB' });
    expect(store.rate('RUB', '2020-06-01')?.source).toBe('ECB');
    // A Saturday reads Friday's rates, as the radar does.
    expect(store.rate('EUR', '2019-03-16')).toBeUndefined();
  });

  it('asks the Central Bank, a second apart, only about days the ECB cannot price', async () => {
    const { feed, store, pause, run } = setUp();
    const result = await run();
    expect(feed.asked).toEqual(['2019-03-15', '2019-03-16']);
    expect(pause.waits).toEqual([1_000]);
    expect(result.cbu).toEqual({ days: 2, stored: 0, asked: 2, added: 4, unreadable: 0 });
    // Stored on the day the Bank set the rate, not the day asked about.
    expect(store.rate('UZS', '2019-03-14')).toEqual({
      unitsPerUsd: '8400.0000000000',
      source: 'CBU',
    });
    expect(store.rate('KGS', '2019-03-15')).toEqual({
      unitsPerUsd: '70.0833333333',
      source: 'CBU',
    });
    expect(store.rate('KZT', '2019-03-14')?.source).toBe('CBU');
  });

  it('never stores the Central Bank over the ECB, nor over any stored rate', async () => {
    const { store, run } = setUp();
    store.rates.set('UZS:2019-03-14', { unitsPerUsd: '8399.0000000000', source: 'CBU' });
    store.rates.set('JPY:2019-03-15', { unitsPerUsd: '111.0000000000', source: 'ECB' });
    await run();
    expect(store.rate('EUR', '2019-03-14')).toBeUndefined();
    expect(store.rate('RUB', '2019-03-14')).toBeUndefined();
    expect(store.rate('RUB', '2019-03-15')?.source).toBe('ECB');
    expect(store.rate('UZS', '2019-03-14')?.unitsPerUsd).toBe('8399.0000000000');
    expect(store.rate('JPY', '2019-03-15')?.unitsPerUsd).toBe('111.0000000000');
  });

  it('does not ask again about a date a Central Bank rate is stored on', async () => {
    const { feed, store, run } = setUp();
    store.rates.set('UZS:2019-03-15', { unitsPerUsd: '8405.0000000000', source: 'CBU' });
    const result = await run();
    expect(feed.asked).toEqual(['2019-03-16']);
    expect(result.cbu).toMatchObject({ stored: 1, asked: 1 });
  });

  it('runs as a chain of batches that resumes after the last day it did', async () => {
    const { jobs, run } = setUp();
    const first = await run({ limit: 2, continueUntilDone: true });
    expect(first).toMatchObject({ to: '2019-03-16', remaining: 1, continued: true });
    expect(jobs.named('backfill-fx')[0]?.inputs).toEqual([
      { afterDate: '2019-03-16', limit: 2, continueUntilDone: true },
    ]);
    const last = await run({ afterDate: '2019-03-16', limit: 2, continueUntilDone: true });
    expect(last).toMatchObject({ from: '2020-06-01', days: 1, remaining: 0, continued: false });
    expect(jobs.named('backfill-fx')).toHaveLength(1);
  });

  it('does nothing, not even read the ECB, when no day is left', async () => {
    const { feed, run } = setUp();
    expect(await run({ afterDate: '2020-06-01' })).toEqual({ days: 0, continued: false });
    expect(feed.asked).toEqual([]);
  });

  it('skips a date whose answer is not a rate table', async () => {
    const { feed, run } = setUp([{ day: '2019-03-17', currency: 'UZS' }]);
    const result = await run();
    expect(feed.asked).toEqual(['2019-03-17']);
    expect(result.cbu).toMatchObject({ asked: 1, added: 0, unreadable: 1 });
  });

  it('tries an unreachable Bank again, then stops with the day to resume after', async () => {
    const { feed, pause, run } = setUp();
    feed.failures.set('2019-03-15', 2);
    await run();
    expect(pause.waits).toEqual([5_000, 15_000, 1_000]);

    const stuck = setUp();
    stuck.feed.failures.set('2019-03-16', 3);
    await expect(stuck.run()).rejects.toThrow(
      'Central Bank rates for 2019-03-16 not read; resume after 2019-03-15',
    );
    expect(stuck.store.rate('UZS', '2019-03-14')?.source).toBe('CBU');
  });

  it('says a cancelled job was cancelled, not that the Bank failed', async () => {
    const { feed, store, jobs } = setUp();
    const controller = new AbortController();
    // A deploy restarts the worker during the pause before the second request.
    class Cancelling extends Pause {
      wait(): Promise<void> {
        controller.abort();
        return Promise.reject(controller.signal.reason as Error);
      }
    }
    const handler = new BackfillFxHandler(feed, store, jobs, new FixedClock(NOW), new Cancelling());
    const context = testContext({ ...CONTEXT, signal: controller.signal });
    await expect(handler.handle({ limit: 100, continueUntilDone: true }, context)).rejects.toThrow(
      'stopped at 2019-03-16, the job was cancelled; resume after 2019-03-15',
    );
    expect(feed.asked).toEqual(['2019-03-15']);
  });
});
