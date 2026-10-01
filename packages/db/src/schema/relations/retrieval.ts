import { relations } from 'drizzle-orm';

import { organizations, users } from '../accounts.js';
import { chatConversations, chatMessages } from '../chat.js';
import { documents } from '../documents.js';
import { chunks, indexedSources } from '../retrieval.js';
import { notices } from '../tenders.js';

export const chunksRelations = relations(chunks, ({ one }) => ({
  notice: one(notices, { fields: [chunks.noticeId], references: [notices.id] }),
  document: one(documents, { fields: [chunks.documentId], references: [documents.id] }),
}));

export const indexedSourcesRelations = relations(indexedSources, ({ one }) => ({
  notice: one(notices, { fields: [indexedSources.noticeId], references: [notices.id] }),
  document: one(documents, { fields: [indexedSources.documentId], references: [documents.id] }),
}));

export const chatConversationsRelations = relations(chatConversations, ({ one, many }) => ({
  user: one(users, { fields: [chatConversations.userId], references: [users.id] }),
  organization: one(organizations, {
    fields: [chatConversations.organizationId],
    references: [organizations.id],
  }),
  notice: one(notices, { fields: [chatConversations.noticeId], references: [notices.id] }),
  messages: many(chatMessages),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  conversation: one(chatConversations, {
    fields: [chatMessages.conversationId],
    references: [chatConversations.id],
  }),
}));
