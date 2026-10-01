import { Injectable } from '@nestjs/common';
import type { PartitionListQuery, SyncRunListQuery } from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import { backfillPartitions, notices, syncRuns } from '@pintell/db/schema';
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, or, type SQL } from 'drizzle-orm';

import { toLimitOffset } from '../../../common/http/pagination.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import type { PartitionProgressRow } from '../shared/archive-progress.js';
import { countAll, matchesText } from '../shared/sql.js';
import type { PartitionRow, PartitionSpec } from './partition-plan.js';

export type SyncRunRow = typeof syncRuns.$inferSelect;

const partitionColumns = {
  id: backfillPartitions.id,
  kind: backfillPartitions.kind,
  label: backfillPartitions.label,
  filters: backfillPartitions.filters,
  status: backfillPartitions.status,
  nextOffset: backfillPartitions.nextOffset,
  total: backfillPartitions.total,
  pagesDone: backfillPartitions.pagesDone,
  pagesFailed: backfillPartitions.pagesFailed,
  createdCount: backfillPartitions.createdCount,
  updatedCount: backfillPartitions.updatedCount,
  unchangedCount: backfillPartitions.unchangedCount,
  lastError: backfillPartitions.lastError,
  leaseUntil: backfillPartitions.leaseUntil,
  startedAt: backfillPartitions.startedAt,
  completedAt: backfillPartitions.completedAt,
  updatedAt: backfillPartitions.updatedAt,
};

export type ResetOutcome =
  | { readonly status: 'reset'; readonly row: PartitionRow }
  | { readonly status: 'leased' }
  | { readonly status: 'missing' };

/** Sync-run audit trail and backfill checkpoints (L-08, L-45). */
@Injectable()
export class IngestionRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async syncRuns(query: SyncRunListQuery): Promise<{ rows: SyncRunRow[]; total: number }> {
    const conditions: SQL[] = [];
    if (query.source !== undefined) {
      conditions.push(eq(syncRuns.source, query.source));
    }
    if (query.status !== undefined) {
      conditions.push(inArray(syncRuns.status, query.status));
    }
    if (query.trigger !== undefined) {
      conditions.push(inArray(syncRuns.trigger, query.trigger));
    }
    if (query.q !== undefined) {
      conditions.push(matchesText(query.q, [syncRuns.error]));
    }
    const where = and(...conditions);
    const { limit, offset } = toLimitOffset(query);
    const [rows, totals] = await Promise.all([
      this.database.db
        .select()
        .from(syncRuns)
        .where(where)
        .orderBy(desc(syncRuns.startedAt), desc(syncRuns.id))
        .limit(limit)
        .offset(offset),
      this.database.db.select({ count: countAll() }).from(syncRuns).where(where),
    ]);
    return { rows, total: totals[0]?.count ?? 0 };
  }

  async partitions(query: PartitionListQuery): Promise<{ rows: PartitionRow[]; total: number }> {
    const conditions: SQL[] = [];
    if (query.status !== undefined) {
      conditions.push(inArray(backfillPartitions.status, query.status));
    }
    if (query.kind !== undefined) {
      conditions.push(eq(backfillPartitions.kind, query.kind));
    }
    if (query.q !== undefined) {
      conditions.push(matchesText(query.q, [backfillPartitions.id, backfillPartitions.label]));
    }
    const where = and(...conditions);
    const { limit, offset } = toLimitOffset(query);
    const [rows, totals] = await Promise.all([
      this.database.db
        .select(partitionColumns)
        .from(backfillPartitions)
        .where(where)
        .orderBy(asc(backfillPartitions.id))
        .limit(limit)
        .offset(offset),
      this.database.db.select({ count: countAll() }).from(backfillPartitions).where(where),
    ]);
    return { rows, total: totals[0]?.count ?? 0 };
  }

  async findPartition(id: string): Promise<PartitionRow | null> {
    const [row] = await this.database.db
      .select(partitionColumns)
      .from(backfillPartitions)
      .where(eq(backfillPartitions.id, id))
      .limit(1);
    return row ?? null;
  }

  /** Every partition's walk state, for the archive summary (a few hundred rows at most). */
  async partitionProgress(): Promise<PartitionProgressRow[]> {
    return this.database.db
      .select({
        key: backfillPartitions.id,
        status: backfillPartitions.status,
        nextOffset: backfillPartitions.nextOffset,
        upstreamTotal: backfillPartitions.total,
      })
      .from(backfillPartitions);
  }

  /** Stored notices, counted as the dashboard's archive block counts them. */
  async noticeCount(): Promise<number> {
    const [row] = await this.database.db.select({ count: countAll() }).from(notices);
    return row?.count ?? 0;
  }

  async noticeExists(id: string): Promise<boolean> {
    const [row] = await this.database.db
      .select({ id: notices.id })
      .from(notices)
      .where(eq(notices.id, id))
      .limit(1);
    return row !== undefined;
  }

  async partitionKeys(): Promise<Set<string>> {
    const rows = await this.database.db
      .select({ id: backfillPartitions.id })
      .from(backfillPartitions);
    return new Set(rows.map((row) => row.id));
  }

  /** Countries already present in the World Bank mirror (partition discovery). */
  async knownWorldBankCountries(): Promise<string[]> {
    const rows = await this.database.db
      .selectDistinct({ country: notices.country })
      .from(notices)
      .where(and(eq(notices.source, 'worldbank'), isNotNull(notices.country)));
    return rows.flatMap((row) => (row.country === null ? [] : [row.country]));
  }

  /** Inserts what does not exist yet; returns how many rows this call created. */
  async createPartitions(specs: readonly PartitionSpec[], executor: Executor): Promise<number> {
    if (specs.length === 0) {
      return 0;
    }
    const created = await executor
      .insert(backfillPartitions)
      .values(
        specs.map((spec) => ({
          id: spec.key,
          kind: spec.kind,
          label: spec.label,
          filters: spec.filters,
        })),
      )
      .onConflictDoNothing({ target: backfillPartitions.id })
      .returning({ id: backfillPartitions.id });
    return created.length;
  }

  async countPartitions(executor: Executor): Promise<number> {
    const [row] = await executor.select({ count: countAll() }).from(backfillPartitions);
    return row?.count ?? 0;
  }

  /**
   * Back to offset 0 — unless a worker holds the lease right now: its slice
   * would write its checkpoint over the reset the moment it finishes.
   */
  async resetPartition(id: string, now: Date, executor: Executor): Promise<ResetOutcome> {
    const [row] = await executor
      .update(backfillPartitions)
      .set({
        status: 'pending',
        nextOffset: 0,
        pagesDone: 0,
        pagesFailed: 0,
        lastError: null,
        leaseUntil: null,
        startedAt: null,
        completedAt: null,
      })
      .where(
        and(
          eq(backfillPartitions.id, id),
          or(isNull(backfillPartitions.leaseUntil), lt(backfillPartitions.leaseUntil, now)),
        ),
      )
      .returning(partitionColumns);
    if (row !== undefined) {
      return { status: 'reset', row };
    }
    return (await this.findPartition(id)) === null ? { status: 'missing' } : { status: 'leased' };
  }
}
