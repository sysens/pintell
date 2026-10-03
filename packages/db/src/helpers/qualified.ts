import { type Column, type SQL, sql } from 'drizzle-orm';
import { CasingCache } from 'drizzle-orm/casing';

// The same conversion the client applies (`casing: 'snake_case'`).
const casing = new CasingCache('snake_case');

/**
 * `"table"."column"`, qualified wherever it is printed.
 *
 * Drizzle prints the select list of a single-table query (and every
 * `returning` list) with bare column names. A correlated subquery there that
 * names the outer row as `${documents.id}` becomes `"id"`, which Postgres
 * binds to the subquery's own table first: wrong counts, or `uuid = text`.
 * Name the outer row with `qualified(documents.id)` instead; it is a nested
 * fragment, which that rewrite leaves alone.
 */
export function qualified(column: Column): SQL {
  return sql`${column.table}.${sql.identifier(casing.getColumnCasing(column))}`;
}
