import type { JsonObject } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { createdAt, descending, timestamptz, updatedAt } from './columns.js';
import {
  noticeSourceEnum,
  partitionKindEnum,
  partitionStatusEnum,
  syncRunStatusEnum,
} from './enums.js';

/**
 * Audit trail of every sync execution. "Did the last sync succeed" is asked
 * per source: a healthy World Bank run says nothing about ADB being reachable.
 */
export const syncRuns = pgTable(
  'sync_runs',
  {
    id: uuid().primaryKey().defaultRandom(),
    source: noticeSourceEnum().notNull(),
    // What started the run (a schedule, an operator, a backfill slice).
    trigger: text().notNull(),
    status: syncRunStatusEnum().notNull().default('running'),
    startedAt: timestamptz().notNull().defaultNow(),
    finishedAt: timestamptz(),

    pagesFetched: integer().notNull().default(0),
    pagesFailed: integer().notNull().default(0),
    noticesSeen: integer().notNull().default(0),
    createdCount: integer().notNull().default(0),
    updatedCount: integer().notNull().default(0),
    unchangedCount: integer().notNull().default(0),
    failedCount: integer().notNull().default(0),
    // Fetched and deliberately not stored: the country is outside the focus
    // group. Kept apart from failures, which mean upstream sent something
    // unusable.
    outOfScopeCount: integer().notNull().default(0),
    upstreamTotal: integer(),
    error: text(),
    details: jsonb().$type<JsonObject>().notNull().default({}),
  },
  (t) => [
    index('sync_runs_source_started_idx').on(t.source, descending(t.startedAt)),
    index('sync_runs_started_idx').on(descending(t.startedAt)),
  ],
);

/** Upstream query parameters that define one archive partition. */
export interface BackfillFilters {
  country?: string | undefined;
  methodCode?: string | undefined;
}

/**
 * One resumable slice of the World Bank archive. Upstream caps the offset at
 * 100,000 rows per query while the archive holds ~413,000 notices, so history
 * is walked per country (and per country × method when a country alone exceeds
 * the cap). Each row is a checkpoint: a crash or a rate-limited window never
 * loses progress.
 */
export const backfillPartitions = pgTable(
  'backfill_partitions',
  {
    // Stable partition key: `recent`, `country:India`, `country:India|method:QCBS`.
    id: text().primaryKey(),
    kind: partitionKindEnum().notNull(),
    label: text(),
    filters: jsonb().$type<BackfillFilters>().notNull().default({}),
    // The partition this one was split from when upstream reported more rows
    // than the offset cap can reach.
    parentId: text().references((): AnyPgColumn => backfillPartitions.id, {
      onDelete: 'cascade',
    }),
    status: partitionStatusEnum().notNull().default('pending'),
    nextOffset: integer().notNull().default(0),
    total: integer(),
    pagesDone: integer().notNull().default(0),
    pagesFailed: integer().notNull().default(0),
    createdCount: integer().notNull().default(0),
    updatedCount: integer().notNull().default(0),
    unchangedCount: integer().notNull().default(0),
    lastError: text(),
    // A worker owns the partition until this instant; an expired lease means the
    // worker died and the slice may be claimed again.
    leaseUntil: timestamptz(),
    startedAt: timestamptz(),
    completedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('backfill_partitions_status_kind_idx').on(t.status, t.kind),
    index('backfill_partitions_parent_idx').on(t.parentId),
    check('backfill_partitions_next_offset_non_negative', sql`${t.nextOffset} >= 0`),
  ],
);

/**
 * Daily reference rates. Money in different currencies is compared only
 * through a rate from this table; without one the verdict is `unknown` with
 * reason `currency_mismatch` (rewrite decision R8).
 */
export const fxRates = pgTable(
  'fx_rates',
  {
    currency: varchar({ length: 3 }).notNull(),
    rateDate: date({ mode: 'string' }).notNull(),
    // How many units of `currency` buy one US dollar on `rate_date`.
    unitsPerUsd: numeric({ precision: 20, scale: 10 }).notNull(),
    source: text().notNull(),
    fetchedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.currency, t.rateDate] }),
    check('fx_rates_currency_iso', sql`${t.currency} ~ '^[A-Z]{3}$'`),
    check('fx_rates_units_positive', sql`${t.unitsPerUsd} > 0`),
  ],
);

/**
 * Each bank's logo as last stored (`refresh-source-logos`): read from the
 * bank's own site, checked and, for an SVG, rewritten before it is kept. A
 * failed refresh keeps the last good logo and records why in `last_error`,
 * which also says why the page did not give the logo when the fallback did.
 */
export const sourceLogos = pgTable(
  'source_logos',
  {
    source: noticeSourceEnum().primaryKey(),
    storageKey: text().notNull(),
    contentType: text().notNull(),
    byteSize: integer().notNull(),
    sha256: varchar({ length: 64 }).notNull(),
    // Where the bytes came from, and whether the bank's page named it or the fallback was used.
    originUrl: text().notNull(),
    located: text().notNull(),
    fetchedAt: timestamptz().notNull(),
    checkedAt: timestamptz().notNull(),
    lastError: text(),
  },
  (t) => [
    check('source_logos_sha256_hex', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check('source_logos_located', sql`${t.located} in ('page', 'fallback')`),
    check('source_logos_byte_size_positive', sql`${t.byteSize} > 0`),
  ],
);
