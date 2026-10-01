import type { JsonObject, VendorCapability } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core';

import { organizations, users } from './accounts.js';
import { createdAt, descending, timestamptz, updatedAt } from './columns.js';
import { requirements } from './compliance-requirements.js';
import { assessmentStatusEnum, declarationEnum } from './enums.js';
import { notices } from './tenders.js';

const EMPTY_CAPABILITY: VendorCapability = { scalars: {}, collections: {} };

/**
 * What one organization declares about itself. An absent key means "not
 * declared" and evaluates to `unknown`, never `failed`, so a partly filled
 * profile is a normal state. One profile per organization: the API reads the
 * session's organization and never takes a profile id from the client (the
 * legacy sequential ids exposed every vendor's finances, Q8).
 */
export const vendorProfiles = pgTable('vendor_profiles', {
  organizationId: text()
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  capability: jsonb().$type<VendorCapability>().notNull().default(EMPTY_CAPABILITY),
  // Inputs to the match score (sector, geography); free text as vendors type it.
  sectors: text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  countries: text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  updatedByUserId: text().references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * A vendor's own yes/no answer to one extracted criterion. A claim by the
 * vendor about itself, never presented as something the tender said; the
 * verdict records who decided (legacy D27), and it only settles what the
 * engine left unknown.
 *
 * Keyed to the criterion's stable identity (`requirements.criterion_id`), not
 * to the row: extraction replaces rows on every re-read, and an answer tied
 * to a row id was deleted with it. Two layers that read one criterion under
 * two keys still produce two identities, so answering one never answers the
 * other. `requirement_id` keeps the row that was answered, while it exists.
 */
export const declarations = pgTable(
  'declarations',
  {
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    noticeId: text()
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    criterionId: text().notNull(),
    requirementId: uuid().references(() => requirements.id, { onDelete: 'set null' }),
    answer: declarationEnum().notNull(),
    updatedByUserId: text().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.criterionId] }),
    index('declarations_notice_idx').on(t.noticeId),
    index('declarations_criterion_idx').on(t.criterionId),
    index('declarations_requirement_idx')
      .on(t.requirementId)
      .where(sql`${t.requirementId} is not null`),
  ],
);

/**
 * The last computed readiness of one organization for one notice.
 *
 * A cache, never a verdict source: the assessment endpoint recomputes from the
 * engine every time and writes here on the way out, so a stale row can be
 * wrong in a list and never in a verdict. A missing row means "not assessed
 * yet", not zero.
 */
export const complianceScores = pgTable(
  'compliance_scores',
  {
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    noticeId: text()
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    status: assessmentStatusEnum().notNull(),
    // Satisfied weight over total weight, in [0, 1]: kept unrounded so it can be
    // sorted and compared.
    score: real().notNull(),
    // What `score` would reach if every unknown were satisfied; the gap to 1 is
    // what is already lost (legacy D29).
    ceiling: real().notNull(),
    // The weights the two fractions divide, so a row can be checked against its
    // own inputs.
    earned: real().notNull(),
    openWeight: real().notNull(),
    lost: real().notNull(),
    total: real().notNull(),
    requirements: integer().notNull(),
    satisfied: integer().notNull(),
    // A mandatory criterion failed: ordering by score alone would rank an
    // impossible bid above a possible one.
    blocked: boolean().notNull(),
    // The status or score rests on the vendor's own answers, not only on the profile.
    selfDeclared: boolean().notNull().default(false),
    computedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.noticeId] }),
    index('compliance_scores_organization_score_idx').on(t.organizationId, descending(t.score)),
    index('compliance_scores_notice_idx').on(t.noticeId),
    check(
      'compliance_scores_fractions',
      sql`${t.score} between 0 and 1 and ${t.ceiling} between 0 and 1`,
    ),
  ],
);

/**
 * Relevance of a notice to an organization's profile (technical task Module 2,
 * R10): 0–100 with a sector/experience/geography/financial breakdown. Like
 * compliance_scores, a recomputable cache; `scorer_version` marks rows written
 * by an older scoring method so they are recomputed rather than trusted.
 */
export const matchScores = pgTable(
  'match_scores',
  {
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    noticeId: text()
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    score: smallint().notNull(),
    // Null when an eligibility gate could not be evaluated (unknown, not failed).
    hardEligibilityPass: boolean(),
    // Shape owned by the scoring contract; validated with its schema on write.
    breakdown: jsonb().$type<JsonObject>().notNull(),
    explanation: text(),
    scorerVersion: integer().notNull(),
    computedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.noticeId] }),
    index('match_scores_organization_score_idx').on(t.organizationId, descending(t.score)),
    index('match_scores_notice_idx').on(t.noticeId),
    check('match_scores_score_range', sql`${t.score} between 0 and 100`),
  ],
);
