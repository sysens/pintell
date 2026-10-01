import { relations } from 'drizzle-orm';

import { organizations } from '../accounts.js';
import {
  evaluationCriteria,
  expertPositions,
  noticeSummaries,
  requiredDocuments,
  requirements,
} from '../compliance-requirements.js';
import { extractionRuns, requirementKeys } from '../compliance-runs.js';
import {
  complianceScores,
  declarations,
  matchScores,
  vendorProfiles,
} from '../compliance-vendors.js';
import { documents } from '../documents.js';
import { expertTypes } from '../experts.js';
import { notices } from '../tenders.js';

export const extractionRunsRelations = relations(extractionRuns, ({ one, many }) => ({
  notice: one(notices, { fields: [extractionRuns.noticeId], references: [notices.id] }),
  document: one(documents, { fields: [extractionRuns.documentId], references: [documents.id] }),
  requirements: many(requirements),
  expertPositions: many(expertPositions),
  evaluationCriteria: many(evaluationCriteria),
  requiredDocuments: many(requiredDocuments),
}));

export const requirementKeysRelations = relations(requirementKeys, ({ many }) => ({
  requirements: many(requirements),
}));

export const requirementsRelations = relations(requirements, ({ one, many }) => ({
  notice: one(notices, { fields: [requirements.noticeId], references: [notices.id] }),
  run: one(extractionRuns, { fields: [requirements.runId], references: [extractionRuns.id] }),
  keyEntry: one(requirementKeys, {
    fields: [requirements.key],
    references: [requirementKeys.key],
  }),
  sourceDocument: one(documents, {
    fields: [requirements.sourceDocumentId],
    references: [documents.id],
  }),
  declarations: many(declarations),
}));

export const expertPositionsRelations = relations(expertPositions, ({ one }) => ({
  notice: one(notices, { fields: [expertPositions.noticeId], references: [notices.id] }),
  run: one(extractionRuns, { fields: [expertPositions.runId], references: [extractionRuns.id] }),
  role: one(expertTypes, { fields: [expertPositions.roleSlug], references: [expertTypes.slug] }),
  sourceDocument: one(documents, {
    fields: [expertPositions.sourceDocumentId],
    references: [documents.id],
  }),
}));

export const evaluationCriteriaRelations = relations(evaluationCriteria, ({ one }) => ({
  notice: one(notices, { fields: [evaluationCriteria.noticeId], references: [notices.id] }),
  run: one(extractionRuns, {
    fields: [evaluationCriteria.runId],
    references: [extractionRuns.id],
  }),
  sourceDocument: one(documents, {
    fields: [evaluationCriteria.sourceDocumentId],
    references: [documents.id],
  }),
}));

export const requiredDocumentsRelations = relations(requiredDocuments, ({ one }) => ({
  notice: one(notices, { fields: [requiredDocuments.noticeId], references: [notices.id] }),
  run: one(extractionRuns, {
    fields: [requiredDocuments.runId],
    references: [extractionRuns.id],
  }),
  sourceDocument: one(documents, {
    fields: [requiredDocuments.sourceDocumentId],
    references: [documents.id],
  }),
}));

export const noticeSummariesRelations = relations(noticeSummaries, ({ one }) => ({
  notice: one(notices, { fields: [noticeSummaries.noticeId], references: [notices.id] }),
  run: one(extractionRuns, { fields: [noticeSummaries.runId], references: [extractionRuns.id] }),
}));

export const vendorProfilesRelations = relations(vendorProfiles, ({ one }) => ({
  organization: one(organizations, {
    fields: [vendorProfiles.organizationId],
    references: [organizations.id],
  }),
}));

export const declarationsRelations = relations(declarations, ({ one }) => ({
  organization: one(organizations, {
    fields: [declarations.organizationId],
    references: [organizations.id],
  }),
  notice: one(notices, { fields: [declarations.noticeId], references: [notices.id] }),
  requirement: one(requirements, {
    fields: [declarations.requirementId],
    references: [requirements.id],
  }),
}));

export const complianceScoresRelations = relations(complianceScores, ({ one }) => ({
  organization: one(organizations, {
    fields: [complianceScores.organizationId],
    references: [organizations.id],
  }),
  notice: one(notices, { fields: [complianceScores.noticeId], references: [notices.id] }),
}));

export const matchScoresRelations = relations(matchScores, ({ one }) => ({
  organization: one(organizations, {
    fields: [matchScores.organizationId],
    references: [organizations.id],
  }),
  notice: one(notices, { fields: [matchScores.noticeId], references: [notices.id] }),
}));
