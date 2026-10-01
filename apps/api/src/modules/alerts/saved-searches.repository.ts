import { Injectable } from '@nestjs/common';
import type { AlertFrequency, JsonObject, TenderFilters } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { notices, savedSearches, users } from '@pintell/db/schema';
import { and, count, desc, eq, gt, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { tenderFilterConditions } from '@pintell/db';
import { resolveTenderFilters } from '@pintell/domain/tenders';

export interface SavedSearchRow {
  readonly id: string;
  readonly name: string;
  /** As stored; validated with the contract's filter schema before use. */
  readonly filters: JsonObject;
  readonly frequency: AlertFrequency;
  readonly lastNotifiedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface SavedSearchWrite {
  readonly name: string;
  readonly filters: JsonObject;
  readonly frequency: AlertFrequency;
}

const columns = {
  id: savedSearches.id,
  name: savedSearches.name,
  filters: savedSearches.filters,
  frequency: savedSearches.frequency,
  lastNotifiedAt: savedSearches.lastNotifiedAt,
  createdAt: savedSearches.createdAt,
  updatedAt: savedSearches.updatedAt,
};

function mine(id: string, userId: string, organizationId: string) {
  return and(
    eq(savedSearches.id, id),
    eq(savedSearches.userId, userId),
    eq(savedSearches.organizationId, organizationId),
  );
}

/** A user's saved searches inside the active organization. */
@Injectable()
export class SavedSearchesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  list(userId: string, organizationId: string, limit: number): Promise<SavedSearchRow[]> {
    return this.database.db
      .select(columns)
      .from(savedSearches)
      .where(
        and(eq(savedSearches.userId, userId), eq(savedSearches.organizationId, organizationId)),
      )
      .orderBy(desc(savedSearches.createdAt), desc(savedSearches.id))
      .limit(limit);
  }

  async find(id: string, userId: string, organizationId: string): Promise<SavedSearchRow | null> {
    const [row] = await this.database.db
      .select(columns)
      .from(savedSearches)
      .where(mine(id, userId, organizationId))
      .limit(1);
    return row ?? null;
  }

  /**
   * Inserts unless the user already has `limit` searches. The user's row is
   * locked for the transaction, so two concurrent creates cannot both pass
   * the count.
   */
  create(
    userId: string,
    organizationId: string,
    input: SavedSearchWrite,
    limit: number,
  ): Promise<SavedSearchRow | 'limit_reached'> {
    return this.database.db.transaction(async (tx) => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
      const [existing] = await tx
        .select({ value: count() })
        .from(savedSearches)
        .where(eq(savedSearches.userId, userId));
      if ((existing?.value ?? 0) >= limit) {
        return 'limit_reached';
      }
      const [row] = await tx
        .insert(savedSearches)
        .values({ userId, organizationId, ...input })
        .returning(columns);
      if (row === undefined) {
        throw new Error('The saved search was not stored');
      }
      return row;
    });
  }

  async update(
    id: string,
    userId: string,
    organizationId: string,
    patch: Partial<SavedSearchWrite>,
  ): Promise<SavedSearchRow | null> {
    const [row] = await this.database.db
      .update(savedSearches)
      .set(patch)
      .where(mine(id, userId, organizationId))
      .returning(columns);
    return row ?? null;
  }

  async remove(id: string, userId: string, organizationId: string): Promise<boolean> {
    const rows = await this.database.db
      .delete(savedSearches)
      .where(mine(id, userId, organizationId))
      .returning({ id: savedSearches.id });
    return rows.length > 0;
  }

  /**
   * Notices first mirrored after `since` that match, counted up to `cap`:
   * the badge needs "12" or "99+", never a scan of the whole archive.
   */
  async countNew(filters: TenderFilters, since: Date, now: Date, cap: number): Promise<number> {
    const matching = this.database.db
      .select({ one: sql<number>`1`.as('one') })
      .from(notices)
      .where(
        and(
          gt(notices.createdAt, since),
          ...tenderFilterConditions(resolveTenderFilters(filters), now),
        ),
      )
      .limit(cap)
      .as('matching');
    const [row] = await this.database.db.select({ value: count() }).from(matching);
    return row?.value ?? 0;
  }
}
