import type { JsonValue } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { organizations, users } from './accounts.js';
import { createdAt, descending, timestamptz, updatedAt } from './columns.js';
import { chatRoleEnum, retrievalModeEnum } from './enums.js';
import { notices } from './tenders.js';

/**
 * One saved thread. Owned by a user inside an organization; every read filters
 * on the owner rather than trusting an id from the client (the random UUID is
 * defence in depth, not the defence).
 */
export const chatConversations = pgTable(
  'chat_conversations',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    // The notice a thread was started from: reopening the thread reopens its scope.
    noticeId: text().references(() => notices.id, { onDelete: 'set null' }),
    // Untitled until the first question names it.
    title: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    // Touched on every turn, so the thread rail orders by "last spoken to".
    lastMessageAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    index('chat_conversations_user_last_message_idx').on(t.userId, descending(t.lastMessageAt)),
    index('chat_conversations_organization_idx').on(t.organizationId),
    index('chat_conversations_notice_idx')
      .on(t.noticeId)
      .where(sql`${t.noticeId} is not null`),
  ],
);

/**
 * One turn. An assistant turn stores its claims and the sources they cite as a
 * snapshot: the citation must open the same passage tomorrow, after the index
 * is rebuilt or the notice re-sanitised.
 */
export const chatMessages = pgTable(
  'chat_messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    conversationId: uuid()
      .notNull()
      .references(() => chatConversations.id, { onDelete: 'cascade' }),
    role: chatRoleEnum().notNull(),
    // The question, or the answer's claims joined into prose — written once so
    // history sent to the model and any export never re-derive it differently.
    text: text().notNull(),
    // Assistant turns only; validated with the contracts chat schemas on write.
    claims: jsonb().$type<JsonValue>(),
    sources: jsonb().$type<JsonValue>(),
    retrieval: retrievalModeEnum(),
    degradedReason: text(),
    // Sentences the model wrote but could not back with a valid citation; kept
    // per answer because a count that only exists in aggregate cannot be checked.
    unsupportedClaims: integer().notNull().default(0),
    // How the answer was produced, as columns because they are aggregated:
    // which model, which routing tier (`fast`/`deep`), which cache tier
    // (`exact`/`semantic`, null on a miss), under which prompt.
    model: text(),
    routeTier: text(),
    cacheTier: text(),
    promptVersion: text(),
    latencyMs: integer(),
    // As the provider reported them; zero on a cache hit. The itemised record
    // behind the token_usage counter.
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    // Newest-first pages of a thread with a stable (created_at, id) cursor.
    index('chat_messages_conversation_created_idx').on(
      t.conversationId,
      descending(t.createdAt),
      descending(t.id),
    ),
    check('chat_messages_unsupported_non_negative', sql`${t.unsupportedClaims} >= 0`),
  ],
);
