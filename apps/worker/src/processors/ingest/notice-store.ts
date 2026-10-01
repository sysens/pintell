import { type Database, inheritProjectSectors } from '@pintell/db';
import { notices } from '@pintell/db/schema';
import type { CountryCorrection, SectorCorrection, StoredListingState } from '@pintell/sources';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import type { NoticeInsert, NoticeUpdate, StoredNoticeState } from './notice-row.js';

/** One page of writes, applied in a single transaction. */
export interface NoticeWriteBatch {
  readonly inserts: readonly NoticeInsert[];
  readonly updates: readonly { readonly id: string; readonly set: NoticeUpdate }[];
  /**
   * Detail pages read this run whose content did not change (listing sources):
   * only the read time and the listing hash move, so the staleness bound
   * restarts and a moved-but-identical listing row is not re-read next tick.
   */
  readonly reads: readonly { readonly id: string; readonly listingHash: string | null }[];
  readonly readAt: Date;
  readonly corrections: readonly CountryCorrection[];
  readonly sectorCorrections: readonly SectorCorrection[];
}

/**
 * What an unchanged re-read writes: the read bookkeeping alone. It leaves
 * `content_changed_at` where the last real change put it, so a notice read
 * again but not revised never counts as modified (`modifiedFrom`).
 */
export function readColumns(
  read: NoticeWriteBatch['reads'][number],
  readAt: Date,
): Pick<NoticeUpdate, 'listingHash' | 'detailFetchedAt' | 'lastSyncedAt'> {
  return { listingHash: read.listingHash, detailFetchedAt: readAt, lastSyncedAt: readAt };
}

/** Notice persistence for the syncs. Abstract so the decision logic is tested without a database. */
export abstract class NoticeStore {
  abstract storedState(ids: readonly string[]): Promise<ReadonlyMap<string, StoredNoticeState>>;
  abstract listingState(ids: readonly string[]): Promise<ReadonlyMap<string, StoredListingState>>;
  abstract write(batch: NoticeWriteBatch): Promise<{ readonly inserted: readonly string[] }>;
}

@Injectable()
export class DrizzleNoticeStore extends NoticeStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async storedState(ids: readonly string[]): Promise<ReadonlyMap<string, StoredNoticeState>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({
        id: notices.id,
        contentHash: notices.contentHash,
        categorySource: notices.categorySource,
      })
      .from(notices)
      .where(inArray(notices.id, [...ids]));
    return new Map(
      rows.map((row): [string, StoredNoticeState] => [
        row.id,
        { contentHash: row.contentHash, categorySource: row.categorySource },
      ]),
    );
  }

  async listingState(ids: readonly string[]): Promise<ReadonlyMap<string, StoredListingState>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({
        id: notices.id,
        listingHash: notices.listingHash,
        detailFetchedAt: notices.detailFetchedAt,
        country: notices.country,
        countries: notices.countries,
        sectorLabels: notices.sectorLabels,
      })
      .from(notices)
      .where(and(inArray(notices.id, [...ids]), isNotNull(notices.listingHash)));
    const state = new Map<string, StoredListingState>();
    for (const row of rows) {
      if (row.listingHash !== null) {
        state.set(row.id, {
          listingHash: row.listingHash,
          detailFetchedAt: row.detailFetchedAt,
          country: row.country ?? '',
          countries: row.countries,
          sectorLabels: row.sectorLabels,
        });
      }
    }
    return state;
  }

  async write(batch: NoticeWriteBatch): Promise<{ readonly inserted: readonly string[] }> {
    return this.db.transaction(async (tx) => {
      // A concurrent writer (a backfill slice on another replica) may have
      // created the row since it was read; its copy stands, and the next run
      // reconciles by content hash.
      const inserted =
        batch.inserts.length === 0
          ? []
          : await tx
              .insert(notices)
              .values([...batch.inserts])
              .onConflictDoNothing({ target: notices.id })
              .returning({ id: notices.id });
      for (const update of batch.updates) {
        await tx.update(notices).set(update.set).where(eq(notices.id, update.id));
      }
      for (const read of batch.reads) {
        await tx
          .update(notices)
          .set(readColumns(read, batch.readAt))
          .where(eq(notices.id, read.id));
      }
      for (const correction of batch.corrections) {
        await tx
          .update(notices)
          .set({
            country: correction.country === '' ? null : correction.country,
            countries: [...correction.countries],
          })
          .where(eq(notices.id, correction.id));
      }
      for (const correction of batch.sectorCorrections) {
        await tx
          .update(notices)
          .set({ sectors: [...correction.sectors], sectorLabels: [...correction.sectorLabels] })
          .where(eq(notices.id, correction.id));
      }
      // A notice naming no sector of its own takes its project's.
      await inheritProjectSectors(tx, {
        noticeIds: [...inserted.map((row) => row.id), ...batch.updates.map((update) => update.id)],
      });
      return { inserted: inserted.map((row) => row.id) };
    });
  }
}
