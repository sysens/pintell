import { describe, expect, it } from 'vitest';

import { FixedClock, testContext } from '../../testing/fakes.js';
import { CONTEXT, NOW, setUp } from './__fixtures__/fx-backfill.js';
import { BackfillFxHandler } from './backfill-fx.handler.js';
import { Pause } from './fx-archives.js';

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
