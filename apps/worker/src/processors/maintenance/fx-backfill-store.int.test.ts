import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

import { createDatabase, type DatabaseHandle } from '@pintell/db';
import { contractAwards, fxRates, noticeEstimates, notices } from '@pintell/db/schema';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DrizzleFxBackfillStore } from './fx-backfill-store.js';

// The FX backfill's reads and writes against a real PostgreSQL: a throwaway
// database on the TEST_DATABASE_URL server, migrated from packages/db/migrations
// and dropped afterwards. Skipped when TEST_DATABASE_URL is unset.
const SERVER_URL = (process.env.TEST_DATABASE_URL ?? '').trim();
const MIGRATIONS = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  '..',
  'packages',
  'db',
  'migrations',
);
const NOW = new Date('2026-12-02T20:00:00.000Z');
const parts = (...printed: [string, string][]) =>
  printed.map(([currency, amount]) => ({ currency, amount }));

describe.skipIf(SERVER_URL === '')('the FX backfill store (PostgreSQL)', () => {
  const name = `pintell_fx_backfill_it_${randomBytes(4).toString('hex')}`;
  let server: DatabaseHandle;
  let handle: DatabaseHandle;
  let store: DrizzleFxBackfillStore;

  async function award(
    id: string,
    source: 'worldbank' | 'ebrd',
    noticeDate: string,
    values: Omit<typeof contractAwards.$inferInsert, 'noticeId' | 'parserVersion'>,
  ): Promise<void> {
    await handle.db.insert(notices).values({
      id,
      source,
      lastSyncedAt: NOW,
      noticeType: 'Contract Award',
      title: id,
      noticeDate,
    });
    await handle.db.insert(contractAwards).values({ noticeId: id, parserVersion: 7, ...values });
  }

  beforeAll(async () => {
    server = createDatabase({ url: SERVER_URL, maxConnections: 1 });
    await server.sql`create database ${server.sql(name)}`;
    const url = new URL(SERVER_URL);
    url.pathname = `/${name}`;
    handle = createDatabase({ url: url.toString(), maxConnections: 2 });
    await migrate(handle.db, { migrationsFolder: MIGRATIONS });
    store = new DrizzleFxBackfillStore(handle.db);
    // Signed in two currencies, its row filed under the first printed.
    await award('OP00082726', 'worldbank', '2019-03-20', {
      awardDate: '2019-03-15',
      currency: 'UZS',
      priceParts: {
        bidPriceOpening: [],
        evaluatedPrice: parts(['USD', '9526957.95']),
        contractPrice: parts(['USD', '9526957.95'], ['KGS', '20732732614.47']),
      },
    });
    // No award date: the notice's own; parsed before price parts were kept.
    await award('OP00010001', 'worldbank', '2015-07-01', { currency: 'eur', priceParts: null });
    // Priced in dollars against an estimate in euros.
    await award('OP00010002', 'worldbank', '2012-01-11', {
      awardDate: '2012-01-10',
      currency: 'USD',
    });
    await handle.db
      .insert(noticeEstimates)
      .values({ noticeId: 'OP00010002', amount: '1000000.00', currency: 'EUR', fetchedAt: NOW });
    // Another bank's award is no World Bank radar's.
    await award('EBRD-1', 'ebrd', '2019-03-15', { awardDate: '2019-03-15', currency: 'AMD' });
  }, 120_000);

  afterAll(async () => {
    await handle.close();
    await server.sql`drop database if exists ${server.sql(name)} with (force)`;
    await server.close();
  });

  const sorted = (rows: readonly { day: string; currency: string }[]) =>
    [...rows].map((row) => `${row.day} ${row.currency}`).sort();

  it("reads every currency of a World Bank award's prices and estimate, by the radar's day", async () => {
    expect(sorted(await store.dayCurrencies(undefined))).toEqual([
      '2012-01-10 EUR',
      '2012-01-10 USD',
      '2015-07-01 eur',
      '2019-03-15 KGS',
      '2019-03-15 USD',
      '2019-03-15 UZS',
    ]);
  });

  it('reads only the days after the cursor', async () => {
    expect(sorted(await store.dayCurrencies('2015-07-01'))).toEqual([
      '2019-03-15 KGS',
      '2019-03-15 USD',
      '2019-03-15 UZS',
    ]);
  });

  it('adds only the rows fx_rates lacks: a Central Bank rate never replaces the ECB', async () => {
    const ecb = [
      { currency: 'EUR', unitsPerUsd: '0.8845643521' },
      { currency: 'USD', unitsPerUsd: '1.0000000000' },
    ];
    expect(await store.addMissing('2019-03-15', ecb, 'ECB', NOW)).toBe(2);
    const cbu = [
      { currency: 'EUR', unitsPerUsd: '0.8900000000' },
      { currency: 'UZS', unitsPerUsd: '8410.0000000000' },
    ];
    expect(await store.addMissing('2019-03-15', cbu, 'CBU', NOW)).toBe(1);
    expect(await store.addMissing('2019-03-15', cbu, 'CBU', NOW)).toBe(0);
    const rows = await handle.db.select().from(fxRates);
    expect(rows.map((row) => `${row.currency} ${row.unitsPerUsd} ${row.source}`).sort()).toEqual([
      'EUR 0.8845643521 ECB',
      'USD 1.0000000000 ECB',
      'UZS 8410.0000000000 CBU',
    ]);
    expect(await store.centralBankDates(['2019-03-15', '2019-03-16'])).toEqual(
      new Set(['2019-03-15']),
    );
    expect(await store.centralBankDates([])).toEqual(new Set());
  });

  it('reads the stored rates of some currencies over a span, whoever wrote them', async () => {
    await store.addMissing(
      '2019-03-05',
      [{ currency: 'KGS', unitsPerUsd: '69.8000000000' }],
      'NBT',
      NOW,
    );
    const rows = await store.ratedBetween(['UZS', 'KGS', 'AMD'], '2019-03-08', '2019-03-15');
    expect(rows.map((row) => `${row.currency} ${row.date}`).sort()).toEqual(['UZS 2019-03-15']);
    const wider = await store.ratedBetween(['KGS'], '2019-03-01', '2019-03-15');
    expect(wider).toEqual([{ currency: 'KGS', date: '2019-03-05' }]);
    expect(await store.ratedBetween([], '2019-03-01', '2019-03-15')).toEqual([]);
  });
});
