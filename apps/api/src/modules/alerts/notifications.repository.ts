import { Injectable } from '@nestjs/common';
import type { JsonObject } from '@pintell/contracts';
import { afterCursor, type DatabaseHandle, exactInstant } from '@pintell/db';
import { notifications } from '@pintell/db/schema';
import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import type { Cursor } from '../member/cursor.js';

export interface NotificationRow {
  readonly id: string;
  readonly type: string;
  readonly payload: JsonObject;
  readonly readAt: Date | null;
  readonly createdAt: Date;
  /** `createdAt` to the microsecond the database stamped: what the next page's cursor carries. */
  readonly cursorAt: string;
}

/** A user's in-app notifications; nobody else's are ever addressed. */
@Injectable()
export class NotificationsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** Newest first, `limit + 1` rows so the caller knows whether a next page exists. */
  list(
    userId: string,
    options: {
      readonly unreadOnly: boolean;
      readonly cursor: Cursor | null;
      readonly limit: number;
    },
  ): Promise<NotificationRow[]> {
    const { cursor } = options;
    return this.database.db
      .select({
        id: notifications.id,
        type: notifications.type,
        payload: notifications.payload,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
        cursorAt: exactInstant(notifications.createdAt),
      })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          options.unreadOnly ? isNull(notifications.readAt) : undefined,
          cursor === null
            ? undefined
            : afterCursor(notifications.createdAt, notifications.id, cursor),
        ),
      )
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(options.limit + 1);
  }

  async unreadCount(userId: string): Promise<number> {
    const [row] = await this.database.db
      .select({ value: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return row?.value ?? 0;
  }

  /** Marks the given unread notifications (or all of them) read; returns how many changed. */
  async markRead(userId: string, ids: readonly string[] | 'all', at: Date): Promise<number> {
    if (ids !== 'all' && ids.length === 0) {
      return 0;
    }
    const rows = await this.database.db
      .update(notifications)
      .set({ readAt: at })
      .where(
        and(
          eq(notifications.userId, userId),
          isNull(notifications.readAt),
          ids === 'all' ? undefined : inArray(notifications.id, [...ids]),
        ),
      )
      .returning({ id: notifications.id });
    return rows.length;
  }
}
