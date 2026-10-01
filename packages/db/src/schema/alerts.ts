import type { JsonObject } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import { index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { organizations, users } from './accounts.js';
import { createdAt, descending, timestamptz, updatedAt } from './columns.js';
import { alertFrequencyEnum } from './enums.js';

/** A tender filter a user saved, optionally delivered as an alert digest. */
export const savedSearches = pgTable(
  'saved_searches',
  {
    id: uuid().primaryKey().defaultRandom(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    // The tender-list filter object; the API validates it with the contracts
    // filter schema on write and on read.
    filters: jsonb().$type<JsonObject>().notNull(),
    frequency: alertFrequencyEnum().notNull(),
    // High-water mark: the next digest covers notices synced after this instant.
    lastNotifiedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('saved_searches_user_idx').on(t.userId, descending(t.createdAt)),
    index('saved_searches_organization_idx').on(t.organizationId),
    // The digest job's work list.
    index('saved_searches_alerting_idx')
      .on(t.frequency, t.lastNotifiedAt)
      .where(sql`${t.frequency} <> 'off'`),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    organizationId: text().references(() => organizations.id, { onDelete: 'cascade' }),
    // Machine type (`saved_search_digest`, `deadline_reminder`, …); clients
    // render it through i18n, never from stored prose.
    type: text().notNull(),
    payload: jsonb().$type<JsonObject>().notNull().default({}),
    readAt: timestamptz(),
    createdAt: createdAt(),
  },
  (t) => [
    index('notifications_user_created_idx').on(t.userId, descending(t.createdAt), descending(t.id)),
    // The unread badge and the unread-first list.
    index('notifications_user_unread_idx')
      .on(t.userId, descending(t.createdAt))
      .where(sql`${t.readAt} is null`),
    index('notifications_organization_idx')
      .on(t.organizationId)
      .where(sql`${t.organizationId} is not null`),
  ],
);
