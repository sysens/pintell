import { type AnyColumn, type SQL, sql } from 'drizzle-orm';

/** A position in a newest-first list: the row a page follows. */
export interface KeysetCursor {
  readonly at: Date;
  readonly id: string;
}

/**
 * The rows after `cursor` in a list ordered by `(at desc, id desc)`, where
 * `at` is a `timestamptz` column and `id` a `uuid` one. A single row
 * comparison, so an index on those two keys answers it.
 *
 * The instant is bound as ISO text on purpose. Drizzle's postgres-js driver
 * encodes a `Date` only as a column's own value (`eq(column, date)`,
 * `.values()`, `.set()`); one interpolated raw into a `sql` template reaches
 * the socket writer as an object and the query fails when it is sent.
 */
export function afterCursor(
  at: AnyColumn<{ data: Date }>,
  id: AnyColumn<{ data: string }>,
  cursor: KeysetCursor,
): SQL {
  return sql`(${at}, ${id}) < (${cursor.at.toISOString()}::timestamptz, ${cursor.id}::uuid)`;
}
