import { relations } from 'drizzle-orm';

import { awardBidders, contractAwards } from '../awards.js';
import { extractionRuns } from '../compliance-runs.js';
import {
  evaluationCriteria,
  expertPositions,
  noticeSummaries,
  requiredDocuments,
  requirements,
} from '../compliance-requirements.js';
import { noticeDocuments } from '../documents.js';
import { teamLeads } from '../people.js';
import { projectDocuments, projectTeamLeads, projects } from '../projects.js';
import { similarAwards } from '../retrieval.js';
import { notices } from '../tenders.js';

// similar_awards points at notices twice; the names pair each side.
const SIMILAR_AWARDS_OF_NOTICE = 'similar_awards_of_notice';
const SIMILAR_AWARDS_AS_NEIGHBOUR = 'similar_awards_as_neighbour';

export const noticesRelations = relations(notices, ({ one, many }) => ({
  // No foreign key backs this (see notices.project_id); the relation still
  // types the join for notice detail pages.
  project: one(projects, { fields: [notices.projectId], references: [projects.id] }),
  award: one(contractAwards),
  summary: one(noticeSummaries),
  documents: many(noticeDocuments),
  extractionRuns: many(extractionRuns),
  requirements: many(requirements),
  expertPositions: many(expertPositions),
  evaluationCriteria: many(evaluationCriteria),
  requiredDocuments: many(requiredDocuments),
  similarAwards: many(similarAwards, { relationName: SIMILAR_AWARDS_OF_NOTICE }),
  similarAwardOf: many(similarAwards, { relationName: SIMILAR_AWARDS_AS_NEIGHBOUR }),
}));

export const similarAwardsRelations = relations(similarAwards, ({ one }) => ({
  notice: one(notices, {
    fields: [similarAwards.noticeId],
    references: [notices.id],
    relationName: SIMILAR_AWARDS_OF_NOTICE,
  }),
  awardNotice: one(notices, {
    fields: [similarAwards.awardNoticeId],
    references: [notices.id],
    relationName: SIMILAR_AWARDS_AS_NEIGHBOUR,
  }),
}));

export const projectsRelations = relations(projects, ({ many }) => ({
  notices: many(notices),
  documents: many(projectDocuments),
  teamLeads: many(projectTeamLeads),
}));

export const projectDocumentsRelations = relations(projectDocuments, ({ one }) => ({
  project: one(projects, { fields: [projectDocuments.projectId], references: [projects.id] }),
}));

export const projectTeamLeadsRelations = relations(projectTeamLeads, ({ one }) => ({
  project: one(projects, { fields: [projectTeamLeads.projectId], references: [projects.id] }),
  teamLead: one(teamLeads, {
    fields: [projectTeamLeads.teamLeadSlug],
    references: [teamLeads.slug],
  }),
}));

export const teamLeadsRelations = relations(teamLeads, ({ many }) => ({
  projects: many(projectTeamLeads),
}));

export const contractAwardsRelations = relations(contractAwards, ({ one, many }) => ({
  notice: one(notices, { fields: [contractAwards.noticeId], references: [notices.id] }),
  bidders: many(awardBidders),
}));

export const awardBiddersRelations = relations(awardBidders, ({ one }) => ({
  award: one(contractAwards, {
    fields: [awardBidders.noticeId],
    references: [contractAwards.noticeId],
  }),
}));
