import { and, eq, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase } from './__fixtures__/it-database.js';
import type { DatabaseHandle } from './client.js';

// What the driver sends for a JavaScript value and what it reads back, through Drizzle as
// the application uses it. postgres.js 4 leaves every parameter's type to the server, where
// version 3 typed booleans, dates and bigints itself; nothing here depended on that, and
// these cases keep it so across driver upgrades. One column per type the schema uses.
const probe = pgTable('it_parameter_types', {
  id: integer().primaryKey(),
  flag: boolean(),
  at: timestamp({ withTimezone: true }),
  day: date({ mode: 'string' }),
  tokens: bigint({ mode: 'number' }),
  amount: numeric(),
  doc: jsonb(),
  tags: text().array(),
});

const AT = new Date('2031-03-15T21:30:00.123Z');
const ROW = {
  id: 1,
  flag: true,
  at: AT,
  day: '2031-03-15',
  tokens: 9_007_199_254_740,
  amount: '12.50',
  doc: { list: [1, { nothing: null }], text: 'o‘zbek "quoted"' },
  tags: ['plain', 'with, comma', 'with "quotes"'],
};

describe.skipIf(IT_DATABASE_URL === undefined)('parameter types against PostgreSQL', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    // One connection, so the session time zone set below is the one every query runs in.
    handle = openItDatabase(1);
    await handle.db.execute(sql`create table ${probe} (
      id integer primary key, flag boolean, at timestamptz, day date,
      tokens bigint, amount numeric, doc jsonb, tags text[])`);
    await handle.db.execute(sql`set time zone 'Asia/Tashkent'`);
    await handle.db.insert(probe).values([ROW, { id: 2, flag: false }]);
  });

  afterAll(async () => {
    await handle.db.execute(sql`drop table if exists ${probe}`);
    await handle.close();
  });

  it('reads back what was written, column by column', async () => {
    const [row] = await handle.db.select().from(probe).where(eq(probe.id, 1));
    expect(row).toEqual(ROW);
  });

  it('stores a timestamp as its instant, whatever the session time zone', async () => {
    const [row] = await handle.db.execute<{ utc: string; day: string }>(
      sql`select to_char(${probe.at} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS') as utc,
            ${probe.day}::text as day from ${probe} where ${probe.id} = 1`,
    );
    expect(row).toEqual({ utc: '2031-03-15T21:30:00.123', day: '2031-03-15' });
  });

  it('compares a boolean column with a bound boolean', async () => {
    const ids = async (flag: boolean): Promise<number[]> => {
      const rows = await handle.db.select({ id: probe.id }).from(probe).where(eq(probe.flag, flag));
      return rows.map((row) => row.id);
    };
    expect(await ids(true)).toEqual([1]);
    expect(await ids(false)).toEqual([2]);
  });

  it('takes an ISO string where the query expects a timestamp, cast or not', async () => {
    const later = new Date(AT.getTime() + 1).toISOString();
    const rows = await handle.db
      .select({ id: probe.id })
      .from(probe)
      .where(
        and(
          sql`${probe.at} < ${later}`,
          sql`(${probe.at}, ${probe.id}) < (${later}::timestamptz, ${5}::int)`,
          sql`${probe.at} is not distinct from ${AT.toISOString()}`,
        ),
      );
    expect(rows).toEqual([{ id: 1 }]);
  });

  it('expands a bound array into a list and matches text[] with a bound array', async () => {
    const rows = await handle.db
      .select({ id: probe.id })
      .from(probe)
      .where(
        and(
          sql`${probe.day} in ${['2031-03-14', '2031-03-15']}`,
          sql`${probe.tags} && ${sql.param(['with, comma', 'absent'])}`,
        ),
      );
    expect(rows).toEqual([{ id: 1 }]);
  });
});
