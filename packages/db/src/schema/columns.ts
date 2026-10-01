import { type ExtraConfigColumn, customType, numeric, timestamp } from 'drizzle-orm/pg-core';

/**
 * Index key for a plain `ORDER BY column DESC`.
 *
 * PostgreSQL sorts NULLs first on DESC, but a Drizzle `.desc()` index key
 * defaults to NULLS LAST. The planner treats the two as different orderings —
 * even on a NOT NULL column — and would sort instead of reading the index in
 * order. Keys meant for "NULLs last" orderings use `.desc().nullsLast()`
 * explicitly, and their queries must say `desc nulls last` too.
 */
export function descending(column: ExtraConfigColumn) {
  return column.desc().nullsFirst();
}

/**
 * Embedding width shared by `chunks` and `answer_cache`. Carried over from the
 * legacy archive (gemini-embedding-001 truncated to 768 dimensions, legacy
 * D43/D57); vectors of another width are not comparable, so changing it means
 * re-embedding everything and a migration of both columns.
 */
export const EMBEDDING_DIMENSIONS = 768;

/**
 * PostgreSQL `tsvector`. Only ever used for STORED generated columns, so the
 * application reads it (for `ts_rank`) but never writes it.
 */
export const tsvector = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'tsvector';
  },
});

/** A point in time, always `timestamptz` (docs/CONVENTIONS.md "Data and time"). */
export function timestamptz() {
  return timestamp({ withTimezone: true, mode: 'date' });
}

export function createdAt() {
  return timestamptz().notNull().defaultNow();
}

/**
 * Refreshed by Drizzle on every `update()` builder call and on the update arm
 * of an upsert. There is no database trigger: a raw `sql` UPDATE must set the
 * column itself.
 */
export function updatedAt() {
  return timestamptz()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
}

/**
 * A monetary amount. Read back as a decimal string so no value is ever
 * rounded through a binary float; the currency lives in its own column
 * (docs/CONVENTIONS.md: numeric(18,2) + ISO code).
 */
export function money() {
  return numeric({ precision: 18, scale: 2 });
}
