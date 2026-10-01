import { httpUrlSchema } from '@pintell/contracts';
import { type AnyColumn, type SQL, sql } from 'drizzle-orm';

/**
 * SQL fragments and value conversions shared by the console repositories.
 *
 * The postgres.js driver hands raw aggregates back as text (Drizzle turns off
 * its date parsers and `count(*)` is int8), so every aggregate here says what
 * it returns and converts it once.
 */

/** `count(*)` (int8, sent as text) as a number. */
export function countAll(condition?: SQL): SQL<number> {
  return condition === undefined
    ? sql<number>`count(*)`.mapWith(Number)
    : sql<number>`count(*) filter (where ${condition})`.mapWith(Number);
}

/** An instant as ISO-8601 UTC text (`…Z`), or null. */
export function isoInstant(expression: SQL | AnyColumn): SQL<string | null> {
  return sql<
    string | null
  >`to_char(${expression} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
}

/**
 * A pattern for `ILIKE` matching `text` anywhere. `%`, `_` and the escape
 * character in the user's text match themselves, never as wildcards.
 */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/** `ILIKE` over any of `columns`, with the text escaped (see `containsPattern`). */
export function matchesText(text: string, columns: readonly (AnyColumn | SQL)[]): SQL {
  const pattern = containsPattern(text);
  const clauses = columns.map((column) => sql`${column} ilike ${pattern}`);
  return sql`(${sql.join(clauses, sql` or `)})`;
}

export function isoOrNull(value: Date | null): string | null {
  return value === null ? null : value.toISOString();
}

/** A scraped or stored link as the contract allows it: http(s) or nothing. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = httpUrlSchema.safeParse(value.trim());
  return parsed.success ? parsed.data : null;
}

/** `numeric` arrives as text; money and costs are shown, never computed on, here. */
export function numericValue(value: string | null): number {
  if (value === null) {
    return 0;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** `numeric` text as a number, or null when the column is empty or not a finite number. */
export function numericOrNull(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Seconds between a start and an end instant, or null while it has not ended. */
export function elapsedSeconds(from: Date, to: Date | null): number | null {
  return to === null ? null : Math.max(0, (to.getTime() - from.getTime()) / 1000);
}
