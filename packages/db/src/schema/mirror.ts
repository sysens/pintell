import { sql } from 'drizzle-orm';
import { check, index, integer, numeric, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

import { timestamptz, updatedAt } from './columns.js';

/** A change-feed sequence number (a bigserial upstream), read back as decimal text. */
function seq() {
  return numeric({ precision: 20, scale: 0 });
}

/**
 * Where Pintell stands in the IFI Aggregator's change feed (docs/MIRROR.md),
 * one row per feed (`ifi`). In write mode the cursor is stored in the same
 * transaction as the batch it follows, so a crash replays at most one batch;
 * in shadow mode after the batch was compared. `cursor_mode` records which
 * mode produced the cursor: a shadow cursor moved past changes that were only
 * compared, so write mode never resumes from one — it re-seeds first.
 */
export const mirrorState = pgTable(
  'mirror_state',
  {
    id: text().primaryKey(),
    // Sealed by the aggregator and opaque here; valid 30 days.
    cursor: text(),
    cursorMode: text(),
    appliedSeq: seq(),
    // The newest sequence number a webhook announced (the API writes it).
    announcedSeq: seq(),
    announcedAt: timestamptz(),
    // The last time a pull read the feed to its end (`hasMore: false`).
    caughtUpAt: timestamptz(),
    seededAt: timestamptz(),
    // A re-seed from the list endpoints in progress: the list being read, the
    // list cursor to resume it from (24 h valid), the feed head taken before
    // the first list (it becomes `cursor` when the last list is done), and the
    // `updatedSince` bound (null reads everything).
    seedPhase: text(),
    seedListCursor: text(),
    seedHeadCursor: text(),
    seedHeadSeq: seq(),
    seedSince: timestamptz(),
    seedStartedAt: timestamptz(),
    lastRunAt: timestamptz(),
    lastRunStatus: text(),
    lastRunDurationMs: integer(),
    lastRunEvents: integer(),
    lastRunApplied: integer(),
    lastRunCompared: integer(),
    lastRunDiscrepancies: integer(),
    lastRunError: text(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      'mirror_state_cursor_mode',
      sql`${t.cursorMode} is null or ${t.cursorMode} in ('shadow', 'write')`,
    ),
    check(
      'mirror_state_last_run_status',
      sql`${t.lastRunStatus} is null or ${t.lastRunStatus} in ('caught_up', 'partial', 'failed')`,
    ),
    check(
      'mirror_state_seed_phase',
      sql`${t.seedPhase} is null or ${t.seedPhase} in ('notices', 'projects', 'awards', 'fx_rates', 'sanctions')`,
    ),
  ],
);

/**
 * What shadow mode found the feed and the local rows disagree on, one row per
 * entity, id and field: a later comparison that agrees deletes the row, so
 * the table holds the open differences, not a growing log. Values are kept
 * short (they are samples for a person, not a copy of the data).
 */
export const mirrorDiscrepancies = pgTable(
  'mirror_discrepancies',
  {
    entity: text().notNull(),
    entityId: text().notNull(),
    // `missing_locally`, `present_locally`, or the compared field.
    field: text().notNull(),
    localValue: text(),
    feedValue: text(),
    seq: seq(),
    firstSeenAt: timestamptz().notNull().defaultNow(),
    lastSeenAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.entity, t.entityId, t.field] }),
    index('mirror_discrepancies_last_seen_idx').on(t.lastSeenAt.desc()),
  ],
);
