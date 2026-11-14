import { Injectable } from '@nestjs/common';
import type { DatabaseHandle } from '@pintell/db';
import { mirrorDiscrepancies, mirrorState } from '@pintell/db/schema';
import { count, desc, eq, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

/** The feed's row in `mirror_state` (the worker writes it; see apps/worker/src/processors/mirror). */
export const MIRROR_FEED_ID = 'ifi';
/** Open differences shown as samples; the counts cover them all. */
const SAMPLE_ROWS = 20;

export type MirrorStateRow = typeof mirrorState.$inferSelect;

export interface DiscrepancyCountRow {
  readonly entity: string;
  readonly field: string;
  readonly count: number;
}

export interface DiscrepancySampleRow {
  readonly entity: string;
  readonly entityId: string;
  readonly field: string;
  readonly localValue: string | null;
  readonly feedValue: string | null;
  readonly seq: string | null;
  readonly lastSeenAt: Date;
}

@Injectable()
export class MirrorStatusRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async state(): Promise<MirrorStateRow | null> {
    const [row] = await this.database.db
      .select()
      .from(mirrorState)
      .where(eq(mirrorState.id, MIRROR_FEED_ID));
    return row ?? null;
  }

  async discrepancyCounts(): Promise<DiscrepancyCountRow[]> {
    return this.database.db
      .select({
        entity: mirrorDiscrepancies.entity,
        field: mirrorDiscrepancies.field,
        count: count(),
      })
      .from(mirrorDiscrepancies)
      .groupBy(mirrorDiscrepancies.entity, mirrorDiscrepancies.field)
      .orderBy(desc(count()), mirrorDiscrepancies.entity, mirrorDiscrepancies.field);
  }

  async discrepancySamples(): Promise<DiscrepancySampleRow[]> {
    return this.database.db
      .select({
        entity: mirrorDiscrepancies.entity,
        entityId: mirrorDiscrepancies.entityId,
        field: mirrorDiscrepancies.field,
        localValue: mirrorDiscrepancies.localValue,
        feedValue: mirrorDiscrepancies.feedValue,
        seq: mirrorDiscrepancies.seq,
        lastSeenAt: mirrorDiscrepancies.lastSeenAt,
      })
      .from(mirrorDiscrepancies)
      .orderBy(desc(mirrorDiscrepancies.lastSeenAt))
      .limit(SAMPLE_ROWS);
  }

  /** The newest sequence number a webhook announced; never moves backwards. */
  async announce(seq: string, at: Date): Promise<void> {
    await this.database.db
      .insert(mirrorState)
      .values({ id: MIRROR_FEED_ID, announcedSeq: seq, announcedAt: at })
      .onConflictDoUpdate({
        target: mirrorState.id,
        set: {
          announcedSeq: sql`greatest(coalesce(${mirrorState.announcedSeq}, 0), excluded.announced_seq)`,
          announcedAt: at,
        },
      });
  }
}
