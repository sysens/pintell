import { Injectable } from '@nestjs/common';
import type { ExtractionLayer, ExtractionRunStatus } from '@pintell/contracts';
import { type DatabaseHandle, failedLayers, failedLayersColumn } from '@pintell/db';
import {
  documents,
  expertPositions,
  extractionRuns,
  isOpenOpportunity,
  noticeDocuments,
  notices,
  requirements,
} from '@pintell/db/schema';
import { arrayOverlaps, desc, eq, inArray, isNull, or, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll, isoInstant } from '../shared/sql.js';

export interface ActiveNotice {
  readonly id: string;
}

export interface StoredRun {
  readonly noticeId: string;
  readonly layers: ExtractionLayer[];
  readonly status: ExtractionRunStatus;
  readonly createdAt: Date;
  /** Layers the run reported an error for: the worker reads them again. */
  readonly failedLayers: readonly ExtractionLayer[];
}

export interface RecentRunRow {
  readonly id: string;
  readonly noticeId: string;
  readonly title: string | null;
  readonly countries: string[];
  readonly layers: ExtractionLayer[];
  readonly status: ExtractionRunStatus;
  readonly model: string | null;
  readonly requirements: number;
  readonly expertPositions: number;
  readonly costUsd: string;
  readonly durationMs: number | null;
  readonly error: string | null;
  readonly createdAt: Date;
}

export interface RunTotals {
  readonly total: number;
  readonly failed: number;
  readonly degraded: number;
  readonly lastRunAt: string | null;
  readonly costUsd: string | null;
}

/**
 * The notices the extraction sweep works through (L-30): open, published
 * opportunities in the focus group. `members` null means no country bound.
 */
export function activeNoticeCondition(now: Date, members: readonly string[] | null): SQL {
  const today = now.toISOString().slice(0, 10);
  const base = sql`${isOpenOpportunity(now)} and (${notices.noticeDate} is null or ${notices.noticeDate} <= ${today})`;
  if (members === null) {
    return base;
  }
  const inGroup = or(
    inArray(notices.country, [...members]),
    arrayOverlaps(notices.countries, [...members]),
  );
  return sql`${base} and ${inGroup}`;
}

/** Reads behind `GET /v1/console/compliance` (L-46). Counts only; never queues work. */
@Injectable()
export class ComplianceStatusRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async activeNotices(condition: SQL): Promise<ActiveNotice[]> {
    return this.database.db.select({ id: notices.id }).from(notices).where(condition);
  }

  private activeIds(condition: SQL): SQL {
    return sql`(select ${notices.id} from ${notices} where ${condition})`;
  }

  /** Public extraction runs (not private uploads, not summary calls) of the active notices. */
  async runs(condition: SQL): Promise<StoredRun[]> {
    const rows = await this.database.db
      .select({
        noticeId: extractionRuns.noticeId,
        layers: extractionRuns.layers,
        status: extractionRuns.status,
        createdAt: extractionRuns.createdAt,
        failed: failedLayersColumn,
      })
      .from(extractionRuns)
      .where(
        sql`${extractionRuns.noticeId} in ${this.activeIds(condition)} and ${extractionRuns.ownerOrganizationId} is null and ${extractionRuns.purpose} = 'extraction'`,
      );
    return rows.map(({ failed, ...run }) => ({ ...run, failedLayers: failedLayers(failed) }));
  }

  /**
   * When each active notice's newest readable public document reached it: the
   * later of its fetch and its link, as the worker's already-read decision reads it.
   */
  async latestDocuments(condition: SQL): Promise<Map<string, Date>> {
    const rows = await this.database.db
      .select({
        noticeId: noticeDocuments.noticeId,
        fetchedAt: isoInstant(
          sql`max(greatest(${documents.fetchedAt}, ${noticeDocuments.discoveredAt}))`,
        ),
      })
      .from(noticeDocuments)
      .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
      .where(
        sql`${noticeDocuments.noticeId} in ${this.activeIds(condition)} and ${documents.status} = 'fetched' and ${documents.textChars} > 0 and ${documents.ownerOrganizationId} is null`,
      )
      .groupBy(noticeDocuments.noticeId);
    const latest = new Map<string, Date>();
    for (const row of rows) {
      if (row.fetchedAt !== null) {
        latest.set(row.noticeId, new Date(row.fetchedAt));
      }
    }
    return latest;
  }

  /** Active notices with at least one public requirement / expert position. */
  async withExtractedRows(condition: SQL): Promise<{ requirements: number; experts: number }> {
    const active = this.activeIds(condition);
    const [withRequirements, withExperts] = await Promise.all([
      this.database.db
        .select({ count: sql<number>`count(distinct ${requirements.noticeId})`.mapWith(Number) })
        .from(requirements)
        .where(
          sql`${requirements.noticeId} in ${active} and ${requirements.ownerOrganizationId} is null`,
        ),
      this.database.db
        .select({
          count: sql<number>`count(distinct ${expertPositions.noticeId})`.mapWith(Number),
        })
        .from(expertPositions)
        .where(
          sql`${expertPositions.noticeId} in ${active} and ${expertPositions.ownerOrganizationId} is null`,
        ),
    ]);
    return {
      requirements: withRequirements[0]?.count ?? 0,
      experts: withExperts[0]?.count ?? 0,
    };
  }

  async runTotals(): Promise<RunTotals> {
    const [row] = await this.database.db
      .select({
        total: countAll(),
        failed: countAll(sql`${extractionRuns.status} = 'failed'`),
        degraded: countAll(sql`${extractionRuns.status} = 'degraded'`),
        lastRunAt: isoInstant(sql`max(${extractionRuns.createdAt})`),
        costUsd: sql<string | null>`sum(${extractionRuns.costUsd})::text`,
      })
      .from(extractionRuns);
    return row ?? { total: 0, failed: 0, degraded: 0, lastRunAt: null, costUsd: null };
  }

  async pendingReviews(): Promise<number> {
    const [row] = await this.database.db
      .select({ count: countAll() })
      .from(requirements)
      .where(eq(requirements.reviewStatus, 'pending'));
    return row?.count ?? 0;
  }

  /** The newest runs with what each produced, counted by the run's own id. */
  async recentRuns(limit: number): Promise<RecentRunRow[]> {
    return this.database.db
      .select({
        id: extractionRuns.id,
        noticeId: extractionRuns.noticeId,
        title: notices.title,
        countries: notices.countries,
        layers: extractionRuns.layers,
        status: extractionRuns.status,
        model: extractionRuns.model,
        requirements:
          sql<number>`(select count(*) from ${requirements} where ${requirements.runId} = ${extractionRuns.id})`.mapWith(
            Number,
          ),
        expertPositions:
          sql<number>`(select count(*) from ${expertPositions} where ${expertPositions.runId} = ${extractionRuns.id})`.mapWith(
            Number,
          ),
        costUsd: extractionRuns.costUsd,
        durationMs: extractionRuns.durationMs,
        error: extractionRuns.error,
        createdAt: extractionRuns.createdAt,
      })
      .from(extractionRuns)
      .innerJoin(notices, eq(notices.id, extractionRuns.noticeId))
      .where(isNull(extractionRuns.ownerOrganizationId))
      .orderBy(desc(extractionRuns.createdAt))
      .limit(limit);
  }
}
