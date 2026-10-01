import { relations } from 'drizzle-orm';

import { organizations } from '../accounts.js';
import { documentSpans, documentTexts, documents, noticeDocuments } from '../documents.js';
import { notices } from '../tenders.js';

export const documentsRelations = relations(documents, ({ one, many }) => ({
  ownerOrganization: one(organizations, {
    fields: [documents.ownerOrganizationId],
    references: [organizations.id],
  }),
  notices: many(noticeDocuments),
  text: one(documentTexts),
  spans: many(documentSpans),
}));

export const noticeDocumentsRelations = relations(noticeDocuments, ({ one }) => ({
  notice: one(notices, { fields: [noticeDocuments.noticeId], references: [notices.id] }),
  document: one(documents, { fields: [noticeDocuments.documentId], references: [documents.id] }),
}));

export const documentTextsRelations = relations(documentTexts, ({ one }) => ({
  document: one(documents, { fields: [documentTexts.documentId], references: [documents.id] }),
}));

export const documentSpansRelations = relations(documentSpans, ({ one }) => ({
  document: one(documents, { fields: [documentSpans.documentId], references: [documents.id] }),
}));
