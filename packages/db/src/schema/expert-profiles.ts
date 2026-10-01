import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  date,
  index,
  pgTable,
  smallint,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { cefrLevelEnum, degreeEnum, languageProficiencyEnum } from './enums.js';
import { experts, terms } from './experts.js';

// Dated profile rows pointing at the shared vocabularies (legacy D69): "who
// speaks English at C1 and has worked for the World Bank" is an indexed join,
// not a guess over spellings.
//
// Every vocabulary reference is ON DELETE RESTRICT, including the optional
// ones: deleting "World Bank" must not silently erase the employment history
// that names it. A term in use is merged or renamed, not deleted.

function expertId() {
  return uuid()
    .notNull()
    .references(() => experts.id, { onDelete: 'cascade' });
}

function termReference() {
  return uuid().references(() => terms.id, { onDelete: 'restrict' });
}

/** An empty end date means the period is ongoing. */
function periodInOrder(table: string, start: AnyPgColumn, end: AnyPgColumn) {
  return check(
    `${table}_period_in_order`,
    sql`${start} is null or ${end} is null or ${end} >= ${start}`,
  );
}

export const expertExperiences = pgTable(
  'expert_experiences',
  {
    id: uuid().primaryKey().defaultRandom(),
    expertId: expertId(),
    // Employer (term kind `organization`).
    organizationTermId: termReference(),
    // Job title as vocabulary (kind `job`): feeds role derivation.
    jobTermId: termReference(),
    // Where the work was done (kind `region`).
    regionTermId: termReference(),
    // The title exactly as the expert held it, when it differs from the job term.
    positionTitle: text(),
    country: text(),
    startDate: date({ mode: 'string' }),
    endDate: date({ mode: 'string' }),
    // Rich text from the console editor, sanitised with the notice allow-list on write.
    informationHtml: text(),
    ordinal: smallint().notNull().default(0),
  },
  (t) => [
    index('expert_experiences_expert_idx').on(t.expertId, t.ordinal),
    index('expert_experiences_organization_idx').on(t.organizationTermId),
    index('expert_experiences_job_idx').on(t.jobTermId),
    index('expert_experiences_region_idx').on(t.regionTermId),
    periodInOrder('expert_experiences', t.startDate, t.endDate),
  ],
);

export const expertEducations = pgTable(
  'expert_educations',
  {
    id: uuid().primaryKey().defaultRandom(),
    expertId: expertId(),
    institutionTermId: termReference(),
    // Null only where a free-text history did not state one.
    degree: degreeEnum(),
    fieldOfStudy: text(),
    grade: text(),
    description: text(),
    startDate: date({ mode: 'string' }),
    endDate: date({ mode: 'string' }),
    ordinal: smallint().notNull().default(0),
  },
  (t) => [
    index('expert_educations_expert_idx').on(t.expertId, t.ordinal),
    index('expert_educations_institution_idx').on(t.institutionTermId),
    index('expert_educations_degree_idx').on(t.degree),
    periodInOrder('expert_educations', t.startDate, t.endDate),
  ],
);

export const expertLanguages = pgTable(
  'expert_languages',
  {
    id: uuid().primaryKey().defaultRandom(),
    expertId: expertId(),
    languageTermId: uuid()
      .notNull()
      .references(() => terms.id, { onDelete: 'restrict' }),
    // Enum order is CEFR order (A1 lowest), so "at least B2" is `level >= 'B2'`.
    level: cefrLevelEnum(),
    proficiency: languageProficiencyEnum(),
    ordinal: smallint().notNull().default(0),
  },
  (t) => [
    unique('expert_languages_expert_language_key').on(t.expertId, t.languageTermId),
    index('expert_languages_language_level_idx').on(t.languageTermId, t.level),
  ],
);

/** Memberships and affiliations (professional bodies, associations). */
export const expertOrganizations = pgTable(
  'expert_organizations',
  {
    id: uuid().primaryKey().defaultRandom(),
    expertId: expertId(),
    organizationTermId: uuid()
      .notNull()
      .references(() => terms.id, { onDelete: 'restrict' }),
    role: text(),
    startDate: date({ mode: 'string' }),
    endDate: date({ mode: 'string' }),
    ordinal: smallint().notNull().default(0),
  },
  (t) => [
    index('expert_organizations_expert_idx').on(t.expertId, t.ordinal),
    index('expert_organizations_organization_idx').on(t.organizationTermId),
    periodInOrder('expert_organizations', t.startDate, t.endDate),
  ],
);

export const expertCertifications = pgTable(
  'expert_certifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    expertId: expertId(),
    certificateTermId: uuid()
      .notNull()
      .references(() => terms.id, { onDelete: 'restrict' }),
    // Issuing body (term kind `organization`).
    issuerTermId: termReference(),
    issuedOn: date({ mode: 'string' }),
    expiresOn: date({ mode: 'string' }),
    credentialId: text(),
    // Why the expert holds it, or what it was needed for.
    purpose: text(),
    ordinal: smallint().notNull().default(0),
  },
  (t) => [
    index('expert_certifications_expert_idx').on(t.expertId, t.ordinal),
    index('expert_certifications_certificate_idx').on(t.certificateTermId),
    index('expert_certifications_issuer_idx').on(t.issuerTermId),
    periodInOrder('expert_certifications', t.issuedOn, t.expiresOn),
  ],
);
