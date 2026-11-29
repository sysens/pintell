import { and, desc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase, rolledBack } from '../__fixtures__/it-database.js';
import type { DatabaseHandle, Transaction } from '../client.js';
import { organizations, users } from '../schema/accounts.js';
import { notifications } from '../schema/alerts.js';
import { auditLog } from '../schema/audit.js';
import { chatConversations, chatMessages } from '../schema/chat.js';
import { afterCursor, exactInstant, type KeysetCursor } from './keyset.js';

const USER = 'user_it_keyset';
const ORG = 'org_it_keyset';
// One instant to the millisecond and its two neighbours: a cursor that arrived
// an hour or a millisecond off would repeat or drop a row here.
const AT = new Date('2031-05-10T10:00:00.123Z');
const BEFORE = new Date(AT.getTime() - 1);
const AFTER = new Date(AT.getTime() + 1);

function uuid(n: number): string {
  return `00000000-0000-4000-8000-00000000000${n}`;
}

/** Reads a list to its end, `size` rows at a time, the last row of a page being the next cursor. */
async function walk(
  page: (cursor: KeysetCursor | null) => Promise<KeysetCursor[]>,
  size: number,
): Promise<string[]> {
  const seen: string[] = [];
  let cursor: KeysetCursor | null = null;
  for (;;) {
    const rows = await page(cursor);
    seen.push(...rows.map((row) => row.id));
    const last = rows.at(-1);
    if (rows.length < size || last === undefined) {
      return seen;
    }
    cursor = last;
  }
}

/** The user's notifications, `size` a page, as the API's repository reads them. */
function notificationIds(tx: Transaction, size: number): Promise<string[]> {
  return walk(
    (cursor) =>
      tx
        .select({ id: notifications.id, at: exactInstant(notifications.createdAt) })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, USER),
            cursor === null
              ? undefined
              : afterCursor(notifications.createdAt, notifications.id, cursor),
          ),
        )
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(size),
    size,
  );
}

// The lists the API pages with this condition, on their own tables and
// columns: the API has no integration suite, so its queries are proven here.
describe.skipIf(IT_DATABASE_URL === undefined)('keyset pages against PostgreSQL', () => {
  let handle: DatabaseHandle;

  beforeAll(() => {
    handle = openItDatabase();
  });

  afterAll(async () => {
    await handle.close();
  });

  it('pages notifications newest first with no gap or repeat, the id breaking a tie', () =>
    rolledBack(handle.db, async (tx) => {
      const notification = (n: number, createdAt: Date) => ({
        id: uuid(n),
        userId: USER,
        type: 'it_keyset',
        createdAt,
      });
      await tx.insert(users).values({ id: USER });
      await tx
        .insert(notifications)
        .values([
          notification(1, BEFORE),
          notification(2, AT),
          notification(3, AT),
          notification(4, AT),
          notification(5, AFTER),
        ]);
      expect(await notificationIds(tx, 2)).toEqual([5, 4, 3, 2, 1].map(uuid));
    }));

  it('keeps the rows that share a millisecond: the cursor carries the microseconds', () =>
    rolledBack(handle.db, async (tx) => {
      // What `now()` stamps and no JS date can hold. A cursor cut to .123 used to
      // lose every row here but the first page and the last one.
      const stamped = [
        [1, '2031-05-10T10:00:00.122999Z'],
        [2, '2031-05-10T10:00:00.123001Z'],
        [3, '2031-05-10T10:00:00.123456Z'],
        [4, '2031-05-10T10:00:00.123456Z'],
        [5, '2031-05-10T10:00:00.123456Z'],
        [6, '2031-05-10T10:00:00.123999Z'],
        [7, '2031-05-10T10:00:00.124000Z'],
      ] as const;
      await tx.insert(users).values({ id: USER });
      await tx.insert(notifications).values(
        stamped.map(([n, at]) => ({
          id: uuid(n),
          userId: USER,
          type: 'it_keyset',
          createdAt: sql`${at}::timestamptz`,
        })),
      );
      const stored = await tx
        .select({ id: notifications.id, at: exactInstant(notifications.createdAt) })
        .from(notifications)
        .where(eq(notifications.userId, USER))
        .orderBy(notifications.id);
      expect(stored.map((row) => row.at)).toEqual(stamped.map(([, at]) => at));
      expect(await notificationIds(tx, 2)).toEqual([7, 6, 5, 4, 3, 2, 1].map(uuid));
    }));

  it('returns every notification one statement wrote, whatever instant the database gave', () =>
    rolledBack(handle.db, async (tx) => {
      await tx.insert(users).values({ id: USER });
      // As the reminder jobs write them: one insert, one `now()` for all.
      const written = await tx
        .insert(notifications)
        .values([1, 2, 3, 4, 5].map((n) => ({ id: uuid(n), userId: USER, type: 'it_keyset' })))
        .returning({ id: notifications.id });
      expect(written).toHaveLength(5);
      expect(await notificationIds(tx, 2)).toEqual([5, 4, 3, 2, 1].map(uuid));
    }));

  it('pages the audit log of one transaction, a bigint id breaking the tie', () =>
    rolledBack(handle.db, async (tx) => {
      // Every entry written inside a transaction gets that transaction's `now()`.
      const written = await tx
        .insert(auditLog)
        .values(Array.from({ length: 5 }, () => ({ action: 'it.keyset', targetType: 'it_keyset' })))
        .returning({ id: auditLog.id });
      const seen = await walk(async (cursor) => {
        const rows = await tx
          .select({ id: auditLog.id, at: exactInstant(auditLog.createdAt) })
          .from(auditLog)
          .where(
            and(
              eq(auditLog.targetType, 'it_keyset'),
              cursor === null ? undefined : afterCursor(auditLog.createdAt, auditLog.id, cursor),
            ),
          )
          .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
          .limit(2);
        return rows.map((row) => ({ id: String(row.id), at: row.at }));
      }, 2);
      expect(seen).toEqual(
        written
          .map((row) => row.id)
          .sort((a, b) => b - a)
          .map(String),
      );
    }));

  it('pages conversations by their last message and a thread by its messages', () =>
    rolledBack(handle.db, async (tx) => {
      const conversation = (n: number, lastMessageAt: Date) => ({
        id: uuid(n),
        userId: USER,
        organizationId: ORG,
        lastMessageAt,
      });
      const message = (n: number, createdAt: Date) => ({
        id: uuid(n),
        conversationId: uuid(1),
        role: 'user' as const,
        text: 'x',
        createdAt,
      });
      await tx.insert(users).values({ id: USER });
      await tx.insert(organizations).values({ id: ORG, name: ORG });
      await tx
        .insert(chatConversations)
        .values([conversation(1, AT), conversation(2, AT), conversation(3, AFTER)]);
      await tx.insert(chatMessages).values([message(4, BEFORE), message(5, AT), message(6, AT)]);

      // The chat services build these cursors from the row's JS date: exact for
      // rows stamped from one, which is how every chat row is written.
      const conversations = await walk(async (cursor) => {
        const rows = await tx
          .select({ id: chatConversations.id, at: chatConversations.lastMessageAt })
          .from(chatConversations)
          .where(
            and(
              eq(chatConversations.userId, USER),
              cursor === null
                ? undefined
                : afterCursor(chatConversations.lastMessageAt, chatConversations.id, cursor),
            ),
          )
          .orderBy(desc(chatConversations.lastMessageAt), desc(chatConversations.id))
          .limit(1);
        return rows.map((row) => ({ id: row.id, at: row.at.toISOString() }));
      }, 1);
      expect(conversations).toEqual([3, 2, 1].map(uuid));

      const messages = await walk(async (cursor) => {
        const rows = await tx
          .select({ id: chatMessages.id, at: chatMessages.createdAt })
          .from(chatMessages)
          .where(
            and(
              eq(chatMessages.conversationId, uuid(1)),
              cursor === null
                ? undefined
                : afterCursor(chatMessages.createdAt, chatMessages.id, cursor),
            ),
          )
          .orderBy(desc(chatMessages.createdAt), desc(chatMessages.id))
          .limit(1);
        return rows.map((row) => ({ id: row.id, at: row.at.toISOString() }));
      }, 1);
      expect(messages).toEqual([6, 5, 4].map(uuid));
    }));
});
