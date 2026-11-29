import type { JsonObject, TenderFilters } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  noticeListOrder,
  notices,
  notifications,
  organizations,
  savedSearches,
  users,
} from '@pintell/db/schema';
import type { DigestFrequency } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, gt, isNull, lte } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import { tenderFilterConditions } from '@pintell/db';
import { resolveTenderFilters } from '@pintell/domain/tenders';

export interface DueSearch {
  readonly id: string;
  readonly userId: string;
  readonly organizationId: string;
  readonly name: string;
  /** As stored; validated with the contract schema before use. */
  readonly filters: JsonObject;
  readonly lastNotifiedAt: Date | null;
  readonly createdAt: Date;
}

export interface Matches {
  readonly count: number;
  /** Newest first, at most `top`. */
  readonly noticeIds: readonly string[];
}

export abstract class SavedSearchStore {
  /** Saved searches of `frequency` whose owner can still read the product, after `afterId`. */
  abstract due(
    frequency: DigestFrequency,
    afterId: string | null,
    limit: number,
  ): Promise<DueSearch[]>;
  /** Notices matching `filters` first mirrored in (since, until]. */
  abstract matches(filters: TenderFilters, since: Date, until: Date, top: number): Promise<Matches>;
  /**
   * Stores the notification (when there is one) and advances the high-water
   * mark in one transaction, only if the mark is still `previous` — so two
   * overlapping digests can never announce the same window twice. False when
   * another run got there first.
   */
  abstract deliver(
    search: DueSearch,
    until: Date,
    notification: { readonly type: string; readonly payload: JsonObject } | null,
  ): Promise<boolean>;
}

@Injectable()
export class DrizzleSavedSearchStore extends SavedSearchStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  due(frequency: DigestFrequency, afterId: string | null, limit: number): Promise<DueSearch[]> {
    return this.db
      .select({
        id: savedSearches.id,
        userId: savedSearches.userId,
        organizationId: savedSearches.organizationId,
        name: savedSearches.name,
        filters: savedSearches.filters,
        lastNotifiedAt: savedSearches.lastNotifiedAt,
        createdAt: savedSearches.createdAt,
      })
      .from(savedSearches)
      .innerJoin(organizations, eq(organizations.id, savedSearches.organizationId))
      .innerJoin(users, eq(users.id, savedSearches.userId))
      .where(
        and(
          eq(savedSearches.frequency, frequency),
          // Alerts are product access: a rejected or deleted organization gets none.
          eq(organizations.status, 'confirmed'),
          isNull(organizations.deletedAt),
          isNull(users.deletedAt),
          afterId === null ? undefined : gt(savedSearches.id, afterId),
        ),
      )
      .orderBy(savedSearches.id)
      .limit(limit);
  }

  async matches(filters: TenderFilters, since: Date, until: Date, top: number): Promise<Matches> {
    const where = and(
      gt(notices.createdAt, since),
      lte(notices.createdAt, until),
      ...tenderFilterConditions(resolveTenderFilters(filters), until),
    );
    const [total] = await this.db.select({ value: count() }).from(notices).where(where);
    const value = total?.value ?? 0;
    if (value === 0) {
      return { count: 0, noticeIds: [] };
    }
    const newest = await this.db
      .select({ id: notices.id })
      .from(notices)
      .where(where)
      .orderBy(...noticeListOrder())
      .limit(top);
    return { count: value, noticeIds: newest.map((row) => row.id) };
  }

  async deliver(
    search: DueSearch,
    until: Date,
    notification: { readonly type: string; readonly payload: JsonObject } | null,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const advanced = await tx
        .update(savedSearches)
        .set({ lastNotifiedAt: until })
        .where(
          and(
            eq(savedSearches.id, search.id),
            // Operators bound to the column: a raw `Date` in a `sql` template fails on send.
            search.lastNotifiedAt === null
              ? isNull(savedSearches.lastNotifiedAt)
              : eq(savedSearches.lastNotifiedAt, search.lastNotifiedAt),
          ),
        )
        .returning({ id: savedSearches.id });
      if (advanced.length === 0) {
        return false;
      }
      if (notification !== null) {
        await tx.insert(notifications).values({
          userId: search.userId,
          organizationId: search.organizationId,
          type: notification.type,
          payload: notification.payload,
        });
      }
      return true;
    });
  }
}
