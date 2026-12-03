import { describe, expect, it } from 'vitest';

import { nbtTable, setUp } from './__fixtures__/fx-backfill.js';

/** An award in afghani and soum, 2 June 2014: before the Central Bank of Uzbekistan quoted the afghani. */
const AFGHANI = [
  { day: '2014-06-02', currency: 'AFN' },
  { day: '2014-06-02', currency: 'UZS' },
];

/** The National Bank of Tajikistan on 2 June 2014: 4.93 somoni a dollar, 0.88 for 10 afghani. */
const TAJIK_TABLE = nbtTable(
  '2014-06-02',
  ['USD', '1', '4.9300'],
  ['AFN', '10', '0.8800'],
  ['UZS', '100', '0.2100'],
  ['KGS', '10', '0.9500'],
);

describe('BackfillFxHandler and the National Bank of Tajikistan', () => {
  it('asks it only about what the ECB and the Central Bank of Uzbekistan left without a rate', async () => {
    const { feed, store, run } = setUp(AFGHANI);
    feed.nbt = { '2014-06-02': TAJIK_TABLE };
    const result = await run();
    expect(feed.asked).toEqual(['2014-06-02']);
    expect(feed.nbtAsked).toEqual(['2014-06-02']);
    expect(result.nbt).toEqual({ days: 1, asked: 1, added: 1, unreadable: 0 });
    // 4.93 × 10 / 0.88 afghani a dollar, under the Bank's own source.
    expect(store.rate('AFN', '2014-06-02')).toEqual({
      unitsPerUsd: '56.0227272727',
      source: 'NBT',
    });
    // The soum came from the Central Bank of Uzbekistan; the som was not asked for.
    expect(store.rate('UZS', '2014-05-30')?.source).toBe('CBU');
    expect(store.rate('UZS', '2014-06-02')).toBeUndefined();
    expect(store.rate('KGS', '2014-06-02')).toBeUndefined();
  });

  it('is not asked when a rate within a week is stored, nor when the Central Bank answered', async () => {
    const stored = setUp(AFGHANI);
    stored.feed.nbt = { '2014-06-02': TAJIK_TABLE };
    stored.store.rates.set('AFN:2014-05-27', { unitsPerUsd: '55.9000000000', source: 'NBT' });
    expect((await stored.run()).nbt).toMatchObject({ days: 0, asked: 0 });
    expect(stored.feed.nbtAsked).toEqual([]);

    const covered = setUp();
    await covered.run();
    expect(covered.feed.nbtAsked).toEqual([]);
  });

  it("refuses today's table for a date before its archive", async () => {
    const { feed, store, run } = setUp([{ day: '2006-05-10', currency: 'AFN' }]);
    feed.nbt = {
      '2006-05-10': nbtTable('2026-12-04', ['USD', '1', '9.3231'], ['AFN', '10', '1.3725']),
    };
    const result = await run();
    expect(result.nbt).toEqual({ days: 1, asked: 1, added: 0, unreadable: 1 });
    expect([...store.rates.keys()].filter((key) => key.startsWith('AFN'))).toEqual([]);
  });
});
