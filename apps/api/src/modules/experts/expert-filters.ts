import {
  CEFR_LEVELS,
  type CefrLevel,
  DEGREES,
  type Degree,
  type ExpertDirectoryFilters,
  type ExpertFacet,
} from '@pintell/contracts';
import {
  expertCertifications,
  expertEducations,
  expertExperiences,
  expertLanguages,
  expertOrganizations,
  experts,
  expertTermLinks,
  expertTypeLinks,
  expertTypes,
  terms,
} from '@pintell/db/schema';
import { and, type Column, eq, ilike, inArray, isNotNull, or, type SQL, sql } from 'drizzle-orm';

import { isUuid } from '../member/active-organization.js';

/** Words of `q` matched at most: each word is one more set of subqueries. */
export const MAX_QUERY_WORDS = 6;
const DAYS_PER_YEAR = 365.25;

/** `master` also matches `phd`: the minimum and every degree above it. */
export function degreesFrom(minimum: Degree): Degree[] {
  return DEGREES.slice(DEGREES.indexOf(minimum));
}

/** `B2` also matches C1 and C2. */
export function levelsFrom(minimum: CefrLevel): CefrLevel[] {
  return CEFR_LEVELS.slice(CEFR_LEVELS.indexOf(minimum));
}

/** `%word%` with LIKE's own wildcards escaped, so `50%` searches for "50%". */
export function containsPattern(word: string): string {
  return `%${word.replace(/[\\%_]/gu, (char) => `\\${char}`)}%`;
}

/** Term ids are UUIDs; a value that cannot be one matches nothing rather than failing the cast. */
function ids(values: readonly string[]): string[] {
  return values.filter(isUuid);
}

function belongs(table: SQL, expertColumn: Column, condition: SQL | undefined): SQL {
  return sql`exists (select 1 from ${table} where ${expertColumn} = ${experts.id} and ${condition ?? sql`true`})`;
}

function termIn(expertColumn: Column, table: SQL, column: Column, values: readonly string[]): SQL {
  const wanted = ids(values);
  return wanted.length === 0 ? sql`false` : belongs(table, expertColumn, inArray(column, wanted));
}

const EXPERIENCE = sql`${expertExperiences}`;
const EDUCATION = sql`${expertEducations}`;
const LANGUAGES = sql`${expertLanguages}`;
const MEMBERSHIPS = sql`${expertOrganizations}`;
const CERTIFICATES = sql`${expertCertifications}`;
const TERM_LINKS = sql`${expertTermLinks}`;

type VocabularyFilter =
  | 'job'
  | 'skill'
  | 'company'
  | 'region'
  | 'institution'
  | 'organization'
  | 'certificate'
  | 'issuer';

/** A vocabulary value matches through any of its paths (a job on the profile or in the history). */
const VOCABULARY: Readonly<Record<VocabularyFilter, (values: readonly string[]) => SQL>> = {
  job: (values) =>
    or(
      termIn(expertTermLinks.expertId, TERM_LINKS, expertTermLinks.termId, values),
      termIn(expertExperiences.expertId, EXPERIENCE, expertExperiences.jobTermId, values),
    ) ?? sql`false`,
  skill: (values) => termIn(expertTermLinks.expertId, TERM_LINKS, expertTermLinks.termId, values),
  company: (values) =>
    termIn(expertExperiences.expertId, EXPERIENCE, expertExperiences.organizationTermId, values),
  region: (values) =>
    termIn(expertExperiences.expertId, EXPERIENCE, expertExperiences.regionTermId, values),
  institution: (values) =>
    termIn(expertEducations.expertId, EDUCATION, expertEducations.institutionTermId, values),
  organization: (values) =>
    termIn(
      expertOrganizations.expertId,
      MEMBERSHIPS,
      expertOrganizations.organizationTermId,
      values,
    ),
  certificate: (values) =>
    termIn(
      expertCertifications.expertId,
      CERTIFICATES,
      expertCertifications.certificateTermId,
      values,
    ),
  issuer: (values) =>
    termIn(expertCertifications.expertId, CERTIFICATES, expertCertifications.issuerTermId, values),
};

const VOCABULARY_FILTERS = Object.keys(VOCABULARY) as VocabularyFilter[];

/** Every term id an expert's profile points at, for the name search. */
const linkedTermIds = sql`select ${expertTermLinks.termId} from ${expertTermLinks} where ${expertTermLinks.expertId} = ${experts.id}
  union all select ${expertExperiences.organizationTermId} from ${expertExperiences} where ${expertExperiences.expertId} = ${experts.id}
  union all select ${expertExperiences.jobTermId} from ${expertExperiences} where ${expertExperiences.expertId} = ${experts.id}
  union all select ${expertExperiences.regionTermId} from ${expertExperiences} where ${expertExperiences.expertId} = ${experts.id}
  union all select ${expertEducations.institutionTermId} from ${expertEducations} where ${expertEducations.expertId} = ${experts.id}
  union all select ${expertLanguages.languageTermId} from ${expertLanguages} where ${expertLanguages.expertId} = ${experts.id}
  union all select ${expertOrganizations.organizationTermId} from ${expertOrganizations} where ${expertOrganizations.expertId} = ${experts.id}
  union all select ${expertCertifications.certificateTermId} from ${expertCertifications} where ${expertCertifications.expertId} = ${experts.id}
  union all select ${expertCertifications.issuerTermId} from ${expertCertifications} where ${expertCertifications.expertId} = ${experts.id}`;

/** One word somewhere on the profile: name, summaries, any linked term, experience or study text. */
function mentions(word: string): SQL {
  const pattern = containsPattern(word);
  return (
    or(
      ilike(experts.fullName, pattern),
      ilike(experts.briefInfo, pattern),
      ilike(experts.about, pattern),
      sql`exists (select 1 from ${terms} where ${ilike(terms.name, pattern)} and ${terms.id} in (${linkedTermIds}))`,
      belongs(
        EXPERIENCE,
        expertExperiences.expertId,
        ilike(expertExperiences.informationHtml, pattern),
      ),
      belongs(EDUCATION, expertEducations.expertId, ilike(expertEducations.fieldOfStudy, pattern)),
    ) ?? sql`false`
  );
}

/**
 * Covered span of dated experience, first start to last end (an ongoing row
 * counts to today); rows without a start say nothing about time.
 */
export const experienceSpanDays = sql<
  number | null
>`(select max(coalesce(${expertExperiences.endDate}, current_date)) - min(${expertExperiences.startDate}) from ${expertExperiences} where ${expertExperiences.expertId} = ${experts.id} and ${isNotNull(expertExperiences.startDate)})`;

/**
 * The directory filters as SQL over `experts`, ANDed; list values match any of
 * their values. `skip` leaves one facet's own filter out, so a facet counts
 * its values under every other active filter (choosing one skill must not
 * hide the others). Every relation is an EXISTS subquery: a join would repeat
 * a person once per matching row.
 */
export function expertConditions(filters: ExpertDirectoryFilters, skip?: ExpertFacet): SQL[] {
  const conditions: SQL[] = [];
  if (filters.role !== undefined && skip !== 'role') {
    conditions.push(
      belongs(
        sql`${expertTypeLinks}`,
        expertTypeLinks.expertId,
        inArray(expertTypeLinks.typeSlug, filters.role),
      ),
    );
  }
  if (filters.family !== undefined && skip !== 'family') {
    conditions.push(
      sql`exists (select 1 from ${expertTypeLinks} inner join ${expertTypes} on ${expertTypes.slug} = ${expertTypeLinks.typeSlug} where ${expertTypeLinks.expertId} = ${experts.id} and ${inArray(expertTypes.parentSlug, filters.family)})`,
    );
  }
  if (filters.category !== undefined && skip !== 'category') {
    const wanted = ids(filters.category);
    conditions.push(wanted.length === 0 ? sql`false` : inArray(experts.categoryId, wanted));
  }
  for (const name of VOCABULARY_FILTERS) {
    const values = filters[name];
    if (values !== undefined && skip !== name) {
      conditions.push(VOCABULARY[name](values));
    }
  }
  if (filters.degree !== undefined) {
    conditions.push(
      belongs(
        EDUCATION,
        expertEducations.expertId,
        inArray(expertEducations.degree, degreesFrom(filters.degree)),
      ),
    );
  }
  const spoken = languageCondition(filters, skip);
  if (spoken !== null) {
    conditions.push(spoken);
  }
  if (filters.minExperienceYears !== undefined && filters.minExperienceYears > 0) {
    const days = Math.round(DAYS_PER_YEAR * filters.minExperienceYears);
    conditions.push(sql`${experienceSpanDays} >= ${days}`);
  }
  const words = (filters.q ?? '').split(/\s+/u).filter((word) => word !== '');
  for (const word of words.slice(0, MAX_QUERY_WORDS)) {
    conditions.push(mentions(word));
  }
  return conditions;
}

/**
 * Language, minimum level and proficiency describe one row together: "English
 * at C1". Several languages match anyone speaking one of them at that level.
 */
function languageCondition(
  filters: ExpertDirectoryFilters,
  skip: ExpertFacet | undefined,
): SQL | null {
  const parts: SQL[] = [];
  if (filters.language !== undefined && filters.language.length > 0 && skip !== 'language') {
    const wanted = ids(filters.language);
    parts.push(wanted.length === 0 ? sql`false` : inArray(expertLanguages.languageTermId, wanted));
  }
  if (filters.languageLevel !== undefined) {
    parts.push(inArray(expertLanguages.level, levelsFrom(filters.languageLevel)));
  }
  if (filters.proficiency !== undefined) {
    parts.push(eq(expertLanguages.proficiency, filters.proficiency));
  }
  return parts.length === 0 ? null : belongs(LANGUAGES, expertLanguages.expertId, and(...parts));
}
