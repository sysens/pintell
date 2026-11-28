import { Injectable } from '@nestjs/common';
import type { NoticeSource, SyncRunStatus } from '@pintell/contracts';
import { type DatabaseHandle, startOfUtcDay, tenderFilterWhere } from '@pintell/db';
import { backfillPartitions, isOpportunityNotice, notices, syncRuns } from '@pintell/db/schema';
import { desc, gte, inArray, lt, lte, max, min, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export interface SourceAggregate {
  readonly source: NoticeSource;
  readonly total: number;
  readonly open: number;
  readonly closingToday: number;
  readonly earliestPublishedOn: string | null;
  readonly latestPublishedOn: string | null;
  readonly lastSyncedAt: Date | null;
}

export interface LatestRun {
  readonly source: NoticeSource;
  readonly status: SyncRunStatus;
}

/** When a source's last successful or partial walk ended; a walk that changed nothing still counts. */
export interface CompletedRun {
  readonly source: NoticeSource;
  readonly finishedAt: Date | null;
}

export interface FocusAggregate {
  readonly total: number;
  readonly closingToday: number;
  readonly categorised: number;
  readonly countries: number;
}

export interface ArchiveAggregate {
  readonly partitionsTotal: number;
  readonly partitionsCompleted: number;
  readonly rowsWalked: number;
  readonly rowsReachableKnown: number;
  readonly upstreamTotal: number | null;
}

/**
 * Upstream's offset cap: a World Bank partition can never be walked past this
 * many rows (packages/sources `maxOffset`), so a partition's reachable rows
 * are min(total, cap) — the same arithmetic as `summariseBackfill`.
 */
const WORLD_BANK_MAX_OFFSET = 100_000;
const RECENT_PARTITION = 'recent';

/**
 * The headline numbers, in as few scans as the legacy view managed: one
 * aggregate per publisher over `notices` (every per-source and archive-wide
 * figure is summed from it), one DISTINCT count, the latest run per source
 * (`sync_runs_source_started_idx`) and one aggregate over the partitions.
 */
@Injectable()
export class TenderStatsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  bySource(now: Date): Promise<SourceAggregate[]> {
    // Instants go through column operators: the postgres-js driver cannot
    // serialise a bare Date interpolated into a template.
    const open = sql`${isOpportunityNotice()} and ${gte(notices.deadlineAt, now)}`;
    const today = now.toISOString().slice(0, 10);
    const endOfDay = startOfUtcDay(today, 1);
    return this.database.db
      .select({
        source: notices.source,
        total: sql<number>`count(*)::int`,
        open: sql<number>`(count(*) filter (where ${open}))::int`,
        closingToday: sql<number>`(count(*) filter (where ${open} and ${lt(notices.deadlineAt, endOfDay)}))::int`,
        earliestPublishedOn: min(notices.noticeDate),
        // A forecast is dated when it will open (the EC's 2027 calls), so the
        // newest notice is the newest one already published.
        latestPublishedOn: sql<
          string | null
        >`max(${notices.noticeDate}) filter (where ${lte(notices.noticeDate, today)})`,
        lastSyncedAt: max(notices.lastSyncedAt),
      })
      .from(notices)
      .groupBy(notices.source);
  }

  async countries(): Promise<number> {
    const [row] = await this.database.db
      .select({ countries: sql<number>`count(distinct ${notices.country})::int` })
      .from(notices);
    return row?.countries ?? 0;
  }

  /**
   * The focus feed's figures: one aggregate over the feed (through the shared
   * filter builder, so they count exactly what `focus=true` lists) and the
   * number of region countries it spans.
   */
  async focus(now: Date, region: readonly string[]): Promise<FocusAggregate> {
    const where = tenderFilterWhere({ focus: true, focusCountries: region }, now) ?? sql`true`;
    const endOfDay = startOfUtcDay(now.toISOString().slice(0, 10), 1);
    const [[totals], spread] = await Promise.all([
      this.database.db
        .select({
          total: sql<number>`count(*)::int`,
          closingToday: sql<number>`(count(*) filter (where ${lt(notices.deadlineAt, endOfDay)}))::int`,
          categorised: sql<number>`(count(*) filter (where ${notices.category} <> 'unknown'))::int`,
        })
        .from(notices)
        .where(where),
      region.length === 0
        ? Promise.resolve([])
        : this.database.db.execute<{ countries: number }>(
            sql`select count(distinct listed.country)::int as countries from ${notices} cross join lateral unnest(${notices.countries}) as listed(country) where ${where} and listed.country in ${[...region]}`,
          ),
    ]);
    return {
      total: totals?.total ?? 0,
      closingToday: totals?.closingToday ?? 0,
      categorised: totals?.categorised ?? 0,
      countries: [...spread][0]?.countries ?? 0,
    };
  }

  latestRuns(): Promise<LatestRun[]> {
    return this.database.db
      .selectDistinctOn([syncRuns.source], { source: syncRuns.source, status: syncRuns.status })
      .from(syncRuns)
      .orderBy(syncRuns.source, desc(syncRuns.startedAt));
  }

  lastCompletedRuns(): Promise<CompletedRun[]> {
    return this.database.db
      .select({ source: syncRuns.source, finishedAt: max(syncRuns.finishedAt) })
      .from(syncRuns)
      .where(inArray(syncRuns.status, ['success', 'partial']))
      .groupBy(syncRuns.source);
  }

  async archive(): Promise<ArchiveAggregate> {
    const reachable = sql`least(${backfillPartitions.total}, ${sql.raw(String(WORLD_BANK_MAX_OFFSET))})`;
    const [row] = await this.database.db
      .select({
        partitionsTotal: sql<number>`count(*)::int`,
        partitionsCompleted: sql<number>`(count(*) filter (where ${backfillPartitions.status} in ('completed', 'subdivided')))::int`,
        rowsWalked: sql<number>`coalesce(sum(least(${backfillPartitions.nextOffset}, coalesce(${reachable}, ${backfillPartitions.nextOffset}))), 0)::float8`,
        rowsReachableKnown: sql<number>`coalesce(sum(${reachable}), 0)::float8`,
        upstreamTotal: sql<
          number | null
        >`(max(${backfillPartitions.total}) filter (where ${backfillPartitions.id} = ${RECENT_PARTITION}))::int`,
      })
      .from(backfillPartitions);
    return (
      row ?? {
        partitionsTotal: 0,
        partitionsCompleted: 0,
        rowsWalked: 0,
        rowsReachableKnown: 0,
        upstreamTotal: null,
      }
    );
  }
}
