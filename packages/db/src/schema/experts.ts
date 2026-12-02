import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from './accounts.js';
import { createdAt, updatedAt } from './columns.js';
import { termKindEnum } from './enums.js';

/**
 * The two-level expertise taxonomy: five families and the roles inside them.
 * Shipped vocabulary (seeded, keyed by slug so reseeding updates in place).
 * Experts hang off roles only; the depth limit is enforced by the
 * `expert_types_two_levels` trigger, because seed scripts and SQL consoles
 * never pass through application validation.
 *
 * Signal terms are search vocabulary, never evidence: nothing here reaches a
 * compliance verdict.
 */
export const expertTypes = pgTable(
  'expert_types',
  {
    slug: text().primaryKey(),
    // Null for a family. Restrict: deleting a family that still has roles would
    // take a slice of the directory's vocabulary with it.
    parentSlug: text().references((): AnyPgColumn => expertTypes.slug, {
      onDelete: 'restrict',
      onUpdate: 'cascade',
    }),
    nameEn: text().notNull(),
    nameUz: text().notNull(),
    nameRu: text().notNull(),
    // Stored as written in the source list, ranges included ("ESS1-ESS10").
    signalTerms: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    // The source list's order carries meaning (project management first because
    // almost every tender has it); alphabetical order would lose it.
    position: smallint().notNull().default(0),
  },
  (t) => [
    index('expert_types_parent_position_idx').on(t.parentSlug, t.position),
    check(
      'expert_types_not_own_parent',
      sql`${t.parentSlug} is null or ${t.parentSlug} <> ${t.slug}`,
    ),
    check('expert_types_slug_format', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

/**
 * The seat an expert is put forward for ("Team Leader / Project Manager").
 * Operator-owned: a category in use is deactivated, never deleted.
 */
export const expertCategories = pgTable(
  'expert_categories',
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: text().notNull(),
    nameEn: text().notNull(),
    nameUz: text().notNull(),
    nameRu: text().notNull(),
    position: smallint().notNull().default(0),
    isActive: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('expert_categories_slug_key').on(t.slug),
    check('expert_categories_slug_format', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

/**
 * The six shared vocabularies of the directory (jobs, skills, languages,
 * organizations, regions, certificates) in one table keyed by kind.
 * `normalized_name` (NFKC, case-folded, whitespace collapsed; punctuation kept
 * because "C", "C#" and "C++" are three skills) is unique per kind, so
 * "World Bank" and "world  bank" are one row and never split a filter.
 */
export const terms = pgTable(
  'terms',
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: termKindEnum().notNull(),
    name: text().notNull(),
    normalizedName: text().notNull(),
    // Jobs only: the taxonomy role a job files under, from which an expert's
    // roles are derived.
    roleSlug: text().references(() => expertTypes.slug, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    unique('terms_kind_normalized_name_key').on(t.kind, t.normalizedName),
    index('terms_name_trgm_idx').using('gin', t.name.op('gin_trgm_ops')),
    index('terms_role_idx')
      .on(t.roleSlug)
      .where(sql`${t.roleSlug} is not null`),
    check('terms_role_only_for_jobs', sql`${t.roleSlug} is null or ${t.kind} = 'job'`),
    check('terms_name_not_blank', sql`length(btrim(${t.normalizedName})) > 0`),
  ],
);

/** One person the directory can point a vendor at. */
export const experts = pgTable(
  'experts',
  {
    id: uuid().primaryKey().defaultRandom(),
    fullName: text().notNull(),
    // SHA-256 of the NFKC-folded alphanumerics of the name. Not unique: two
    // people can share a name, and the profile (`linkedinUrl`, or the import's
    // `source`/`sourceRef`) tells them apart. An operator is still shown an
    // expert of the same name before saving.
    identityKey: text().notNull(),
    // Object-storage key of the photo.
    photoKey: text(),
    briefInfo: text(),
    about: text(),
    contactInfo: text(),
    categoryId: uuid()
      .notNull()
      .references(() => expertCategories.id, { onDelete: 'restrict' }),
    // Canonicalised profile URL, so the same person pasted four ways is one row.
    linkedinUrl: text(),
    addedByUserId: text().references(() => users.id, { onDelete: 'set null' }),
    // Where an imported profile came from and its id there (`coresignal`,
    // `587976920`); both null for a profile an operator entered. An import is
    // repeatable and removable by these, and a profile nobody verified stays
    // recognisable as one.
    source: text(),
    sourceRef: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('experts_identity_key_idx').on(t.identityKey),
    uniqueIndex('experts_source_ref_key')
      .on(t.source, t.sourceRef)
      .where(sql`${t.source} is not null`),
    check('experts_source_with_ref', sql`(${t.source} is null) = (${t.sourceRef} is null)`),
    // Unique where present; many experts are known before their profile link is.
    uniqueIndex('experts_linkedin_url_key')
      .on(t.linkedinUrl)
      .where(sql`${t.linkedinUrl} is not null`),
    index('experts_category_idx').on(t.categoryId),
    index('experts_full_name_trgm_idx').using('gin', t.fullName.op('gin_trgm_ops')),
    check('experts_identity_key_hex', sql`${t.identityKey} ~ '^[0-9a-f]{64}$'`),
  ],
);

/**
 * An expert's taxonomy roles. Derived from the roles of the expert's jobs
 * (profile and experience history), never picked by hand (legacy D70).
 */
export const expertTypeLinks = pgTable(
  'expert_type_links',
  {
    expertId: uuid()
      .notNull()
      .references(() => experts.id, { onDelete: 'cascade' }),
    typeSlug: text()
      .notNull()
      .references(() => expertTypes.slug, { onDelete: 'cascade', onUpdate: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.expertId, t.typeSlug] }),
    index('expert_type_links_type_idx').on(t.typeSlug),
  ],
);

/** An expert's current jobs and skills (terms of kind `job` / `skill`). */
export const expertTermLinks = pgTable(
  'expert_term_links',
  {
    expertId: uuid()
      .notNull()
      .references(() => experts.id, { onDelete: 'cascade' }),
    // Restrict: deleting a term in use must not silently strip it from profiles.
    termId: uuid()
      .notNull()
      .references(() => terms.id, { onDelete: 'restrict' }),
  },
  (t) => [
    primaryKey({ columns: [t.expertId, t.termId] }),
    index('expert_term_links_term_idx').on(t.termId),
  ],
);
