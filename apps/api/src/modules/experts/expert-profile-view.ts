import type { Expert, NamedRef } from '@pintell/contracts';

import type { ProfileHead, ProfileRows } from './expert-profile.repository.js';
import { experienceYears, type RoleRow, safeUrl, toRoleRef } from './expert-view.js';

export interface ProfileViewInput {
  readonly head: ProfileHead;
  readonly rows: ProfileRows;
  /** Names of every term the rows point at. */
  readonly names: ReadonlyMap<string, string>;
  readonly category: NamedRef | null;
  readonly roles: readonly RoleRow[];
  readonly photoUrl: string | null;
  readonly today: string;
}

/** Every term id the profile rows reference, for one name lookup. */
export function referencedTerms(rows: ProfileRows): string[] {
  return [
    ...rows.experiences.flatMap((row) => [row.organizationTermId, row.jobTermId, row.regionTermId]),
    ...rows.educations.map((row) => row.institutionTermId),
    ...rows.languages.map((row) => row.languageTermId),
    ...rows.memberships.map((row) => row.organizationTermId),
    ...rows.certificates.flatMap((row) => [row.certificateTermId, row.issuerTermId]),
  ].filter((id): id is string => id !== null);
}

/** One expert in the contract's shape; values point at the shared vocabularies by id. */
export function toExpert(input: ProfileViewInput): Expert {
  const { head, rows, names } = input;
  const ref = (id: string | null): NamedRef | null =>
    id === null ? null : { id, name: names.get(id) ?? '' };
  const required = (id: string): NamedRef => ({ id, name: names.get(id) ?? '' });
  const linked = (kind: 'job' | 'skill'): NamedRef[] =>
    rows.termLinks
      .filter((link) => link.kind === kind)
      .map((link) => ({ id: link.termId, name: link.name }));
  return {
    id: head.id,
    fullName: head.fullName,
    photoUrl: input.photoUrl,
    briefInfo: head.briefInfo,
    about: head.about,
    contactInfo: head.contactInfo,
    linkedinUrl: safeUrl(head.linkedinUrl),
    category: input.category,
    roles: input.roles.map(toRoleRef),
    jobs: linked('job'),
    skills: linked('skill'),
    experiences: rows.experiences.map((row) => ({
      company: ref(row.organizationTermId),
      jobTitle: ref(row.jobTermId),
      region: ref(row.regionTermId),
      startDate: row.startDate,
      endDate: row.endDate,
      informationHtml: row.informationHtml,
    })),
    educations: rows.educations.map((row) => ({
      degree: row.degree,
      institution: ref(row.institutionTermId),
      fieldOfStudy: row.fieldOfStudy,
      startDate: row.startDate,
      endDate: row.endDate,
      grade: row.grade,
      description: row.description,
    })),
    languages: rows.languages.map((row) => ({
      language: required(row.languageTermId),
      level: row.level,
      proficiency: row.proficiency,
    })),
    organizations: rows.memberships.map((row) => ({
      organization: required(row.organizationTermId),
      startDate: row.startDate,
      endDate: row.endDate,
    })),
    certificates: rows.certificates.map((row) => ({
      certificate: required(row.certificateTermId),
      issuer: ref(row.issuerTermId),
      issuedOn: row.issuedOn,
      credentialId: row.credentialId,
      purpose: row.purpose,
    })),
    experienceYears: experienceYears(rows.experiences, input.today),
    createdAt: head.createdAt.toISOString(),
    updatedAt: head.updatedAt.toISOString(),
  };
}
