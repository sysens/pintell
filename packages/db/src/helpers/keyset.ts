import { type AnyColumn, type SQL, sql } from 'drizzle-orm';

/** A position in a newest-first list: the row a page follows. */
export interface KeysetCursor {
  /**
   * The row's instant exactly as stored, as ISO text: `exactInstant(column)`.
   * A JS `Date` stops at milliseconds while `now()` keeps microseconds, and a
   * cursor cut short skips every row that shares its millisecond.
   * `toISOString()` is the whole instant only where every writer stamps the
   * column from a JS date.
   */
  readonly at: string;
  readonly id: string;
}

/** A `timestamptz` column with every digit PostgreSQL stores: `2026-11-29T01:13:00.570181Z`. */
export function exactInstant(at: AnyColumn<{ data: Date }>): SQL<string> {
  return sql<string>`to_char(${at} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
}

// PostgreSQL has no year 0000.
const INSTANT = /^((?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,6})?Z$/;

/**
 * Whether `text` is an instant as `exactInstant` prints it (`toISOString()`
 * prints one too) that PostgreSQL will take. A cursor comes back from a
 * client: one this server did not mint is refused here, not by the database.
 */
export function isExactInstant(text: string): boolean {
  const seconds = INSTANT.exec(text)?.[1];
  if (seconds === undefined) {
    return false;
  }
  // 30 February parses, as 2 March: only a date the calendar has prints back as itself.
  const parsed = new Date(`${seconds}Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(seconds);
}

/**
 * The rows after `cursor` in a list ordered by `(at desc, id desc)`, where
 * `at` is a `timestamptz` column. A single row comparison, so an index on
 * those two keys answers it; the id is cast to its column's own type.
 *
 * The instant is bound as text on purpose. Drizzle's postgres-js driver
 * encodes a `Date` only as a column's own value (`eq(column, date)`,
 * `.values()`, `.set()`); one interpolated raw into a `sql` template reaches
 * the socket writer as an object and the query fails when it is sent.
 */
export function afterCursor(
  at: AnyColumn<{ data: Date }>,
  id: AnyColumn,
  cursor: KeysetCursor,
): SQL {
  return sql`(${at}, ${id}) < (${cursor.at}::timestamptz, ${cursor.id}::${sql.raw(id.getSQLType())})`;
}
