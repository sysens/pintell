import { Injectable } from '@nestjs/common';
import type {
  FacetCount,
  NoticeSource,
  OrganizationStatus,
  SyncRunStatus,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import {
  backfillPartitions,
  isOpportunityNotice,
  notices,
  organizations,
  syncRuns,
} from '@pintell/db/schema';
import {
  type AnyColumn,
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  sql,
} from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import type { PartitionProgressRow } from '../shared/archive-progress.js';
import { countAll, isoInstant } from '../shared/sql.js';

const DAY_MS = 86_400_000;

export interface NoticeTotals {
  readonly total: number;
  readonly open: number;
  readonly closingWithin7Days: number;
  readonly withoutPublishedDate: number;
  readonly earliestPublishedOn: string | null;
  readonly latestPublishedOn: string | null;
  readonly lastSyncedAt: string | null;
}

export interface SyncRunCount {
  readonly source: NoticeSource;
  readonly status: SyncRunStatus;
  readonly count: number;
}

export interface LatestRun {
  readonly source: NoticeSource;
  readonly startedAt: Date;
  readonly status: SyncRunStatus;
}

/** The dashboard's aggregates (L-44). Read-only; the service caches the result. */
@Injectable()
export class OverviewRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** Every headline number in one pass over `notices` (conditional counts). */
  async noticeTotals(now: Date): Promise<NoticeTotals> {
    // Instants go through the column operators: a raw Date parameter is not
    // serialised by the driver once Drizzle has replaced its date handling.
    const open = sql`${isOpportunityNotice()} and ${gte(notices.deadlineAt, now)}`;
    const weekAhead = new Date(now.getTime() + 7 * DAY_MS);
    const [row] = await this.database.db
      .select({
        total: countAll(),
        open: countAll(open),
        closingWithin7Days: countAll(sql`${open} and ${lte(notices.deadlineAt, weekAhead)}`),
        withoutPublishedDate: countAll(sql`${notices.noticeDate} is null`),
        earliestPublishedOn: sql<string | null>`min(${notices.noticeDate})`,
        latestPublishedOn: sql<string | null>`max(${notices.noticeDate})`,
        lastSyncedAt: isoInstant(sql`max(${notices.lastSyncedAt})`),
      })
      .from(notices);
    return (
      row ?? {
        total: 0,
        open: 0,
        closingWithin7Days: 0,
        withoutPublishedDate: 0,
        earliestPublishedOn: null,
        latestPublishedOn: null,
        lastSyncedAt: null,
      }
    );
  }

  async countryCount(): Promise<number> {
    const [row] = await this.database.db
      .select({ count: sql<number>`count(distinct ${notices.country})`.mapWith(Number) })
      .from(notices)
      .where(sql`${notices.country} is not null and ${notices.country} <> ''`);
    return row?.count ?? 0;
  }

  /** Notices per publication year, oldest first; undated rows are counted apart. */
  async perYear(): Promise<{ year: number; count: number }[]> {
    const year = sql<number>`extract(year from ${notices.noticeDate})::int`.mapWith(Number);
    return this.database.db
      .select({ year, count: countAll() })
      .from(notices)
      .where(
        and(
          isNotNull(notices.noticeDate),
          sql`${notices.noticeDate} between '1900-01-01' and '2200-12-31'`,
        ),
      )
      .groupBy(sql`1`)
      .orderBy(sql`1`);
  }

  /** The most frequent values of a text column; `label` names a code (method code → name). */
  async topValues(column: AnyColumn, limit: number, label?: AnyColumn): Promise<FacetCount[]> {
    const rows = await this.database.db
      .select({
        value: sql<string>`${column}`,
        count: countAll(),
        label: label === undefined ? sql<string | null>`null` : sql<string | null>`max(${label})`,
      })
      .from(notices)
      .where(sql`${column} is not null and ${column} <> ''`)
      .groupBy(sql`1`)
      .orderBy(desc(sql`2`), asc(sql`1`))
      .limit(limit);
    return rows;
  }

  /** When a sync last completed (success or partial), whether or not it wrote a notice. */
  async lastCompletedSyncAt(): Promise<string | null> {
    const [row] = await this.database.db
      .select({ finishedAt: isoInstant(sql`max(${syncRuns.finishedAt})`) })
      .from(syncRuns)
      .where(inArray(syncRuns.status, ['success', 'partial']));
    return row?.finishedAt ?? null;
  }

  async syncRunCounts(since: Date): Promise<SyncRunCount[]> {
    return this.database.db
      .select({ source: syncRuns.source, status: syncRuns.status, count: countAll() })
      .from(syncRuns)
      .where(gte(syncRuns.startedAt, since))
      .groupBy(syncRuns.source, syncRuns.status);
  }

  /** The newest run per source, or the newest successful one with `successOnly`. */
  async latestRuns(successOnly: boolean): Promise<LatestRun[]> {
    return this.database.db
      .selectDistinctOn([syncRuns.source], {
        source: syncRuns.source,
        startedAt: syncRuns.startedAt,
        status: syncRuns.status,
      })
      .from(syncRuns)
      .where(successOnly ? eq(syncRuns.status, 'success') : undefined)
      .orderBy(syncRuns.source, desc(syncRuns.startedAt));
  }

  async partitions(): Promise<PartitionProgressRow[]> {
    return this.database.db
      .select({
        key: backfillPartitions.id,
        status: backfillPartitions.status,
        nextOffset: backfillPartitions.nextOffset,
        upstreamTotal: backfillPartitions.total,
      })
      .from(backfillPartitions);
  }

  async organizationCounts(): Promise<Record<OrganizationStatus, number>> {
    const rows = await this.database.db
      .select({ status: organizations.status, count: countAll() })
      .from(organizations)
      .where(isNull(organizations.deletedAt))
      .groupBy(organizations.status);
    const counts: Record<OrganizationStatus, number> = { pending: 0, confirmed: 0, rejected: 0 };
    for (const row of rows) {
      counts[row.status] = row.count;
    }
    return counts;
  }
}
