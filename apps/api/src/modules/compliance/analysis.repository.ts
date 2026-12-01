import { Injectable } from '@nestjs/common';
import { MIN_USEFUL_CHARS } from '@pintell/ai/extraction';
import {
  type DatabaseHandle,
  type Executor,
  latestUsableDocumentArrivals,
  publicExtractionRuns,
} from '@pintell/db';
import {
  analysisRequests,
  isClosedByIssuer,
  isOpportunityNotice,
  notices,
} from '@pintell/db/schema';
import { layerLabel, type RunRecord } from '@pintell/domain/compliance';
import { and, count, eq, gte, isNull, max, or, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export interface AnalysisNotice {
  readonly id: string;
  /** An opportunity whose deadline has not passed (or has none). */
  readonly open: boolean;
}

/** What the analysis state is decided from (`analysisState`). */
export interface AnalysisReadInputs {
  readonly runs: readonly RunRecord[];
  readonly latestDocumentAt: Date | null;
  readonly lastRequestAt: Date | null;
}

export interface AnalysisRequestWrite {
  readonly organizationId: string;
  readonly noticeId: string;
  readonly userId: string | null;
  readonly now: Date;
  /** The request starts a first model read: it takes one of the day's allowance. */
  readonly charge: boolean;
  readonly dayStart: Date;
  readonly limit: number;
}

export type AnalysisRequestOutcome =
  | { readonly status: 'recorded'; readonly charged: boolean; readonly used: number }
  | { readonly status: 'over_quota'; readonly used: number };

function usedSince(executor: Executor, organizationId: string, dayStart: Date): Promise<number> {
  return executor
    .select({ used: count() })
    .from(analysisRequests)
    .where(
      and(
        eq(analysisRequests.organizationId, organizationId),
        eq(analysisRequests.charged, true),
        gte(analysisRequests.firstRequestedAt, dayStart),
      ),
    )
    .then(([row]) => row?.used ?? 0);
}

/** Organizations' requests for a tender's shared analysis, and what decides its state. */
@Injectable()
export class AnalysisRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async notice(noticeId: string, now: Date): Promise<AnalysisNotice | null> {
    const [row] = await this.database.db
      .select({
        id: notices.id,
        open: sql<boolean>`${isOpportunityNotice()} and not ${isClosedByIssuer()} and (${or(isNull(notices.deadlineAt), gte(notices.deadlineAt, now))})`,
      })
      .from(notices)
      .where(eq(notices.id, noticeId))
      .limit(1);
    return row ?? null;
  }

  async readInputs(noticeId: string): Promise<AnalysisReadInputs> {
    const { db } = this.database;
    const [runs, arrived, requests] = await Promise.all([
      publicExtractionRuns(db, [noticeId]),
      latestUsableDocumentArrivals(db, [noticeId], MIN_USEFUL_CHARS),
      db
        .select({ at: max(analysisRequests.requestedAt) })
        .from(analysisRequests)
        .where(eq(analysisRequests.noticeId, noticeId)),
    ]);
    return {
      runs: runs.map((run) => ({
        layers: layerLabel(run.layers),
        status: run.status,
        createdAt: run.createdAt,
        failedLayers: run.failedLayers,
      })),
      latestDocumentAt: arrived.get(noticeId) ?? null,
      lastRequestAt: requests[0]?.at ?? null,
    };
  }

  async requested(organizationId: string, noticeId: string): Promise<boolean> {
    return this.#exists(this.database.db, organizationId, noticeId);
  }

  usedToday(organizationId: string, dayStart: Date): Promise<number> {
    return usedSince(this.database.db, organizationId, dayStart);
  }

  /**
   * Records the request; one that starts a first read only while the day's
   * allowance lasts, and only once per tender. Serialised per organization,
   * so two clicks cannot both take the last read of the day.
   */
  record(write: AnalysisRequestWrite): Promise<AnalysisRequestOutcome> {
    return this.database.db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`analysis:${write.organizationId}`}, 0))`,
      );
      const charge =
        write.charge && !(await this.#exists(tx, write.organizationId, write.noticeId));
      const used = await usedSince(tx, write.organizationId, write.dayStart);
      if (charge && used >= write.limit) {
        return { status: 'over_quota', used };
      }
      await tx
        .insert(analysisRequests)
        .values({
          organizationId: write.organizationId,
          noticeId: write.noticeId,
          requestedByUserId: write.userId,
          charged: charge,
          firstRequestedAt: write.now,
          requestedAt: write.now,
        })
        .onConflictDoUpdate({
          target: [analysisRequests.organizationId, analysisRequests.noticeId],
          set: { requestedAt: write.now },
        });
      return { status: 'recorded', charged: charge, used: charge ? used + 1 : used };
    });
  }

  async #exists(executor: Executor, organizationId: string, noticeId: string): Promise<boolean> {
    const [row] = await executor
      .select({ noticeId: analysisRequests.noticeId })
      .from(analysisRequests)
      .where(
        and(
          eq(analysisRequests.organizationId, organizationId),
          eq(analysisRequests.noticeId, noticeId),
        ),
      )
      .limit(1);
    return row !== undefined;
  }
}
