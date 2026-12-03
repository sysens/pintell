import type { Database } from '@pintell/db';
import {
  isOpenOpportunity,
  mirrorDiscrepancies,
  mirrorState,
  noticeDocuments,
  notices,
} from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, arrayOverlaps, eq, inArray, isNull, notInArray, sql } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import { upsertDiscrepancies } from './discrepancy-writes.js';
import { DrizzleMirrorReads } from './drizzle-reads.js';
import { DrizzleMirrorTx, MIRROR_FEED_ID } from './drizzle-writes.js';
import {
  type Discrepancy,
  type EntityKey,
  type FeedPosition,
  type MirrorReads,
  type MirrorState,
  MirrorStore,
  type MirrorTx,
  type RunRecord,
  SEED_PHASES,
  type SeedPhase,
} from './store.js';

function seedPhase(value: string | null): SeedPhase | null {
  return SEED_PHASES.find((phase) => phase === value) ?? null;
}

function cursorMode(value: string | null): 'shadow' | 'write' | null {
  return value === 'shadow' || value === 'write' ? value : null;
}

@Injectable()
export class DrizzleMirrorStore extends MirrorStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async state(): Promise<MirrorState> {
    const [row] = await this.db
      .select()
      .from(mirrorState)
      .where(eq(mirrorState.id, MIRROR_FEED_ID));
    if (row === undefined) {
      return {
        cursor: null,
        cursorMode: null,
        appliedSeq: null,
        caughtUpAt: null,
        seededAt: null,
        seed: null,
      };
    }
    const phase = seedPhase(row.seedPhase);
    return {
      cursor: row.cursor,
      cursorMode: cursorMode(row.cursorMode),
      appliedSeq: row.appliedSeq,
      caughtUpAt: row.caughtUpAt,
      seededAt: row.seededAt,
      seed:
        phase === null ||
        row.seedHeadCursor === null ||
        row.seedHeadSeq === null ||
        row.seedStartedAt === null
          ? null
          : {
              phase,
              listCursor: row.seedListCursor,
              headCursor: row.seedHeadCursor,
              headSeq: row.seedHeadSeq,
              since: row.seedSince,
              startedAt: row.seedStartedAt,
            },
    };
  }

  reads(): MirrorReads {
    return new DrizzleMirrorReads(this.db);
  }

  transaction<T>(work: (tx: MirrorTx) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(new DrizzleMirrorTx(tx)));
  }

  saveCursor(position: FeedPosition): Promise<void> {
    return new DrizzleMirrorTx(this.db).saveCursor(position);
  }

  async recordDiscrepancies(
    found: readonly Discrepancy[],
    compared: readonly EntityKey[],
    at: Date,
  ): Promise<void> {
    if (found.length === 0 && compared.length === 0) {
      return;
    }
    await this.db.transaction(async (tx) => {
      for (const key of compared) {
        const still = found
          .filter((item) => item.entity === key.entity && item.entityId === key.entityId)
          .map((item) => item.field);
        await tx
          .delete(mirrorDiscrepancies)
          .where(
            and(
              eq(mirrorDiscrepancies.entity, key.entity),
              eq(mirrorDiscrepancies.entityId, key.entityId),
              still.length === 0 ? undefined : notInArray(mirrorDiscrepancies.field, still),
            ),
          );
      }
      await upsertDiscrepancies(tx, found, at);
    });
  }

  async recordRun(run: RunRecord): Promise<void> {
    const set = {
      lastRunAt: run.at,
      lastRunStatus: run.status,
      lastRunDurationMs: run.durationMs,
      lastRunEvents: run.events,
      lastRunApplied: run.applied,
      lastRunCompared: run.compared,
      lastRunDiscrepancies: run.discrepancies,
      lastRunError: run.error,
    };
    await this.db
      .insert(mirrorState)
      .values({ id: MIRROR_FEED_ID, ...set })
      .onConflictDoUpdate({ target: mirrorState.id, set });
  }

  async focusDocuments(
    documentIds: readonly string[],
    now: Date,
    countries: readonly string[] | null,
  ): Promise<string[]> {
    if (documentIds.length === 0) {
      return [];
    }
    const rows = await this.db
      .selectDistinct({ id: noticeDocuments.documentId })
      .from(noticeDocuments)
      .innerJoin(notices, eq(notices.id, noticeDocuments.noticeId))
      .where(
        and(
          inArray(noticeDocuments.documentId, [...documentIds]),
          isOpenOpportunity(now),
          countries === null ? undefined : arrayOverlaps(notices.countries, [...countries]),
          sql`${notices.upstreamDeletedAt} is null`,
        ),
      );
    return rows.map((row) => row.id);
  }

  /**
   * The radar's runs for what a pull wrote: the World Bank projects of the
   * written notices, the written projects a live World Bank notice names (a
   * project new to Pintell, or new documents such as an ISR), and the written
   * notices that name no project.
   */
  async radarTargets(
    written: Readonly<Record<'noticeIds' | 'projectIds', readonly string[]>>,
  ): Promise<{ projectIds: string[]; noticeIds: string[] }> {
    const [rows, projects] = await Promise.all([
      written.noticeIds.length === 0
        ? []
        : this.db
            .select({ id: notices.id, projectId: notices.projectId })
            .from(notices)
            .where(
              and(inArray(notices.id, [...written.noticeIds]), eq(notices.source, 'worldbank')),
            ),
      // The radar runs on a project's World Bank notices: a written project without one is skipped.
      written.projectIds.length === 0
        ? []
        : this.db
            .selectDistinct({ projectId: notices.projectId })
            .from(notices)
            .where(
              and(
                inArray(notices.projectId, [...written.projectIds]),
                eq(notices.source, 'worldbank'),
                isNull(notices.upstreamDeletedAt),
              ),
            ),
    ]);
    return {
      projectIds: [
        ...new Set(
          [...rows, ...projects].flatMap((row) => (row.projectId === null ? [] : [row.projectId])),
        ),
      ],
      noticeIds: rows.filter((row) => row.projectId === null).map((row) => row.id),
    };
  }
}
