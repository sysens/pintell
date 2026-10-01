import { Injectable } from '@nestjs/common';
import {
  type MarkNotificationsReadBody,
  type MarkNotificationsReadResponse,
  type Notification,
  type NotificationListQuery,
  type NotificationListResponse,
  notificationSchema,
} from '@pintell/contracts';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../../common/logging/log-sink.js';
import { isUuid } from '../member/active-organization.js';
import { decodeCursor, encodeCursor } from '../member/cursor.js';
import { type NotificationRow, NotificationsRepository } from './notifications.repository.js';

/**
 * A stored row as the contract's notification: the machine `type` is the
 * kind and the payload its data. A row of a kind this release does not know,
 * or whose payload no longer matches, is left out (and reported) rather than
 * sent as something the client would mis-render.
 */
export function toNotification(row: NotificationRow): Notification | null {
  const parsed = notificationSchema.safeParse({
    id: row.id,
    kind: row.type,
    data: row.payload,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  });
  return parsed.success ? parsed.data : null;
}

/** In-app notifications of the signed-in user (L-63). */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly repository: NotificationsRepository,
    @InjectPinoLogger(NotificationsService.name) private readonly logger: LogSink,
  ) {}

  async list(userId: string, query: NotificationListQuery): Promise<NotificationListResponse> {
    const [rows, unreadCount] = await Promise.all([
      this.repository.list(userId, {
        unreadOnly: query.unreadOnly ?? false,
        cursor: decodeCursor(query.cursor),
        limit: query.limit,
      }),
      this.repository.unreadCount(userId),
    ]);
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    const items = page.flatMap((row) => {
      const notification = toNotification(row);
      if (notification === null) {
        this.logger.warn(
          { notificationId: row.id, type: row.type },
          'notification left out: unknown shape',
        );
        return [];
      }
      return [notification];
    });
    return {
      items,
      nextCursor:
        rows.length > query.limit && last !== undefined
          ? encodeCursor({ at: last.createdAt, id: last.id })
          : null,
      unreadCount,
    };
  }

  /** Ids that are not this user's (or not ids at all) change nothing. */
  async markRead(
    userId: string,
    body: MarkNotificationsReadBody,
  ): Promise<MarkNotificationsReadResponse> {
    const target = 'all' in body ? 'all' : body.ids.filter(isUuid);
    const updated = await this.repository.markRead(userId, target, new Date());
    return { updated, unreadCount: await this.repository.unreadCount(userId) };
  }
}
