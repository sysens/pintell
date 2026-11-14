import type { Database } from '@pintell/db';
import {
  isOpportunityNotice,
  mirrorDiscrepancies,
  mirrorState,
  noticeDocuments,
  notices,
} from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, arrayOverlaps, eq, gte, inArray, notInArray, sql } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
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
      // One row per key, the newest observation winning, as the upsert requires.
      const latest = new Map(
        found.map((item) => [`${item.entity}\u0000${item.entityId}\u0000${item.field}`, item]),
      );
      for (const item of latest.values()) {
        const values = {
          localValue: item.local,
          feedValue: item.feed,
          seq: item.seq,
          lastSeenAt: at,
        };
        await tx
          .insert(mirrorDiscrepancies)
          .values({
            entity: item.entity,
            entityId: item.entityId,
            field: item.field,
            firstSeenAt: at,
            ...values,
          })
          .onConflictDoUpdate({
            target: [
              mirrorDiscrepancies.entity,
              mirrorDiscrepancies.entityId,
              mirrorDiscrepancies.field,
            ],
            set: values,
          });
      }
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
          isOpportunityNotice(),
          gte(notices.deadlineAt, now),
          countries === null ? undefined : arrayOverlaps(notices.countries, [...countries]),
          sql`${notices.upstreamDeletedAt} is null`,
        ),
      );
    return rows.map((row) => row.id);
  }
}
