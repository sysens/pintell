import { sql } from 'drizzle-orm';
import { type PgTable, getTableConfig } from 'drizzle-orm/pg-core';

import type { Executor } from '../client.js';

/**
 * The planner's row estimate for a whole table, for unfiltered list totals
 * where COUNT(*) would scan millions of rows to print one number.
 *
 * Uses the planner's own extrapolation: tuples per page from the last
 * ANALYZE times the table's current page count, so the figure tracks growth
 * between autovacuum runs. Returns null when the table has never been
 * analysed (`reltuples = -1`): the caller then counts exactly, and reports
 * `totalIsEstimate: false`.
 */
export async function estimateRowCount(db: Executor, table: PgTable): Promise<number | null> {
  const { name, schema } = getTableConfig(table);
  const rows = await db.execute<{ estimate: number | null }>(sql`
    select case
      when c.reltuples < 0 then null
      when c.relpages = 0 then c.reltuples::float8
      else (c.reltuples / c.relpages)::float8
        * (pg_relation_size(c.oid) / current_setting('block_size')::float8)
    end as estimate
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where c.relname = ${name} and n.nspname = ${schema ?? 'public'}
  `);
  const estimate = rows[0]?.estimate;
  if (estimate === undefined) {
    throw new Error(`Table ${schema ?? 'public'}.${name} does not exist in the database`);
  }
  // float8 arrives as a JS number (postgres.js parses the type natively).
  return estimate === null ? null : Math.max(0, Math.round(estimate));
}
