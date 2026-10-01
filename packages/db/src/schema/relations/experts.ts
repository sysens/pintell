import { relations } from 'drizzle-orm';

import {
  expertCertifications,
  expertEducations,
  expertExperiences,
  expertLanguages,
  expertOrganizations,
} from '../expert-profiles.js';
import {
  expertCategories,
  expertTermLinks,
  expertTypeLinks,
  expertTypes,
  experts,
  terms,
} from '../experts.js';

// expert_types points at itself; the name pairs `parent` with `children`.
const EXPERT_TYPE_TREE = 'expert_type_tree';

export const expertTypesRelations = relations(expertTypes, ({ one, many }) => ({
  parent: one(expertTypes, {
    fields: [expertTypes.parentSlug],
    references: [expertTypes.slug],
    relationName: EXPERT_TYPE_TREE,
  }),
  children: many(expertTypes, { relationName: EXPERT_TYPE_TREE }),
  experts: many(expertTypeLinks),
}));

export const expertCategoriesRelations = relations(expertCategories, ({ many }) => ({
  experts: many(experts),
}));

export const termsRelations = relations(terms, ({ one }) => ({
  role: one(expertTypes, { fields: [terms.roleSlug], references: [expertTypes.slug] }),
}));

export const expertsRelations = relations(experts, ({ one, many }) => ({
  category: one(expertCategories, {
    fields: [experts.categoryId],
    references: [expertCategories.id],
  }),
  types: many(expertTypeLinks),
  terms: many(expertTermLinks),
  experiences: many(expertExperiences),
  educations: many(expertEducations),
  languages: many(expertLanguages),
  organizations: many(expertOrganizations),
  certifications: many(expertCertifications),
}));

export const expertTypeLinksRelations = relations(expertTypeLinks, ({ one }) => ({
  expert: one(experts, { fields: [expertTypeLinks.expertId], references: [experts.id] }),
  type: one(expertTypes, { fields: [expertTypeLinks.typeSlug], references: [expertTypes.slug] }),
}));

export const expertTermLinksRelations = relations(expertTermLinks, ({ one }) => ({
  expert: one(experts, { fields: [expertTermLinks.expertId], references: [experts.id] }),
  term: one(terms, { fields: [expertTermLinks.termId], references: [terms.id] }),
}));

export const expertExperiencesRelations = relations(expertExperiences, ({ one }) => ({
  expert: one(experts, { fields: [expertExperiences.expertId], references: [experts.id] }),
  organization: one(terms, {
    fields: [expertExperiences.organizationTermId],
    references: [terms.id],
  }),
  job: one(terms, { fields: [expertExperiences.jobTermId], references: [terms.id] }),
  region: one(terms, { fields: [expertExperiences.regionTermId], references: [terms.id] }),
}));

export const expertEducationsRelations = relations(expertEducations, ({ one }) => ({
  expert: one(experts, { fields: [expertEducations.expertId], references: [experts.id] }),
  institution: one(terms, {
    fields: [expertEducations.institutionTermId],
    references: [terms.id],
  }),
}));

export const expertLanguagesRelations = relations(expertLanguages, ({ one }) => ({
  expert: one(experts, { fields: [expertLanguages.expertId], references: [experts.id] }),
  language: one(terms, { fields: [expertLanguages.languageTermId], references: [terms.id] }),
}));

export const expertOrganizationsRelations = relations(expertOrganizations, ({ one }) => ({
  expert: one(experts, { fields: [expertOrganizations.expertId], references: [experts.id] }),
  organization: one(terms, {
    fields: [expertOrganizations.organizationTermId],
    references: [terms.id],
  }),
}));

export const expertCertificationsRelations = relations(expertCertifications, ({ one }) => ({
  expert: one(experts, { fields: [expertCertifications.expertId], references: [experts.id] }),
  certificate: one(terms, {
    fields: [expertCertifications.certificateTermId],
    references: [terms.id],
  }),
  issuer: one(terms, { fields: [expertCertifications.issuerTermId], references: [terms.id] }),
}));
