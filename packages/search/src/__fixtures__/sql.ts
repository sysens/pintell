import { EMBEDDING_DIMENSIONS } from '@pintell/db';
import * as schema from '@pintell/db/schema';
import type { Query, SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/postgres-js';

/** Builds SQL without a connection; nothing built through it executes. */
export const mockDb = drizzle.mock({ schema, casing: 'snake_case' });

const dialect = new PgDialect({ casing: 'snake_case' });

/** A raw fragment as PostgreSQL would receive it. */
export function render(fragment: SQL): Query {
  return dialect.sqlToQuery(fragment);
}

/** A deterministic vector of the column's width. */
export function testVector(seed = 1): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, (_, index) =>
    Number((((index + seed) % 7) / 10).toFixed(2)),
  );
}

/** The SQL string with whitespace collapsed, for readable `toContain` assertions. */
export function flat(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim();
}
