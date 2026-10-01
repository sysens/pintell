import type { ExpertFacet, TermKind } from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import {
  expertCertifications,
  expertEducations,
  expertExperiences,
  expertLanguages,
  expertOrganizations,
  expertTermLinks,
} from '@pintell/db/schema';
import { type Column, isNotNull, sql } from 'drizzle-orm';
import { type PgTable, union } from 'drizzle-orm/pg-core';

/** Facets whose values are terms of the shared vocabularies. */
export type TermFacet = Exclude<ExpertFacet, 'role' | 'family' | 'category'>;

/** The vocabulary a facet's values come from: companies, schools and issuers are organizations. */
export const TERM_FACET_KINDS: Readonly<Record<TermFacet, TermKind>> = {
  job: 'job',
  skill: 'skill',
  language: 'language',
  company: 'organization',
  region: 'region',
  institution: 'organization',
  organization: 'organization',
  certificate: 'certificate',
  issuer: 'organization',
};

export function isTermFacet(facet: ExpertFacet): facet is TermFacet {
  return Object.hasOwn(TERM_FACET_KINDS, facet);
}

/** `(expert, value)` pairs of a vocabulary facet; a job counts on the profile and in the history. */
export function termPairs(db: Executor, facet: TermFacet) {
  const pair = (table: PgTable, expertId: Column, value: Column) =>
    db
      .select({
        expertId: sql<string>`${expertId}`.as('expert_id'),
        value: sql<string>`${value}`.as('value'),
      })
      .from(table)
      .where(isNotNull(value));
  switch (facet) {
    case 'job':
      return union(
        pair(expertTermLinks, expertTermLinks.expertId, expertTermLinks.termId),
        pair(expertExperiences, expertExperiences.expertId, expertExperiences.jobTermId),
      ).as('pairs');
    case 'skill':
      return pair(expertTermLinks, expertTermLinks.expertId, expertTermLinks.termId).as('pairs');
    case 'language':
      return pair(expertLanguages, expertLanguages.expertId, expertLanguages.languageTermId).as(
        'pairs',
      );
    case 'company':
      return pair(
        expertExperiences,
        expertExperiences.expertId,
        expertExperiences.organizationTermId,
      ).as('pairs');
    case 'region':
      return pair(expertExperiences, expertExperiences.expertId, expertExperiences.regionTermId).as(
        'pairs',
      );
    case 'institution':
      return pair(
        expertEducations,
        expertEducations.expertId,
        expertEducations.institutionTermId,
      ).as('pairs');
    case 'organization':
      return pair(
        expertOrganizations,
        expertOrganizations.expertId,
        expertOrganizations.organizationTermId,
      ).as('pairs');
    case 'certificate':
      return pair(
        expertCertifications,
        expertCertifications.expertId,
        expertCertifications.certificateTermId,
      ).as('pairs');
    case 'issuer':
      return pair(
        expertCertifications,
        expertCertifications.expertId,
        expertCertifications.issuerTermId,
      ).as('pairs');
  }
}
