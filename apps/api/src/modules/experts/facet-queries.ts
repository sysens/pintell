import type { ExpertFacet, Locale } from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import { expertCategories, experts, expertTypeLinks, expertTypes, terms } from '@pintell/db/schema';
import {
  and,
  asc,
  type Column,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  type SQL,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { isUuid } from '../member/active-organization.js';
import { containsPattern } from './expert-filters.js';
import { isTermFacet, TERM_FACET_KINDS, termPairs } from './facet-terms.js';

export interface FacetOptions {
  readonly locale: Locale;
  /** Narrows the counted values by name. */
  readonly contains: string | undefined;
  readonly limit: number;
}

const families = alias(expertTypes, 'families');

interface NameColumns {
  readonly nameEn: Column;
  readonly nameUz: Column;
  readonly nameRu: Column;
}

function localizedName(columns: NameColumns, locale: Locale): SQL<string> {
  const column =
    locale === 'uz' ? columns.nameUz : locale === 'ru' ? columns.nameRu : columns.nameEn;
  return sql<string>`coalesce(nullif(${column}, ''), ${columns.nameEn})`;
}

function nameMatches(name: SQL<string> | Column, contains: string | undefined): SQL | undefined {
  return contains === undefined ? undefined : ilike(name, containsPattern(contains));
}

function holders(expertId: Column | SQL.Aliased<string>): SQL<number> {
  return sql<number>`count(distinct ${expertId})`.mapWith(Number);
}

function matchingExperts(db: Executor, conditions: readonly SQL[]) {
  return db
    .select({ id: experts.id })
    .from(experts)
    .where(and(...conditions));
}

/**
 * The values a facet offers: those at least one expert matching `conditions`
 * holds, most held first. `conditions` leave the facet's own filter out.
 */
export function countedFacetQuery(
  db: Executor,
  facet: ExpertFacet,
  conditions: readonly SQL[],
  { locale, contains, limit }: FacetOptions,
) {
  const matching = matchingExperts(db, conditions);
  if (isTermFacet(facet)) {
    const pairs = termPairs(db, facet);
    const tally = holders(pairs.expertId);
    return db
      .select({ value: terms.id, name: terms.name, count: tally })
      .from(pairs)
      .innerJoin(terms, eq(terms.id, pairs.value))
      .where(and(inArray(pairs.expertId, matching), nameMatches(terms.name, contains)))
      .groupBy(terms.id, terms.name)
      .orderBy(desc(tally), asc(terms.name))
      .limit(limit);
  }
  switch (facet) {
    case 'role': {
      const name = localizedName(expertTypes, locale);
      const tally = holders(expertTypeLinks.expertId);
      return db
        .select({ value: expertTypes.slug, name, count: tally })
        .from(expertTypeLinks)
        .innerJoin(expertTypes, eq(expertTypes.slug, expertTypeLinks.typeSlug))
        .where(and(inArray(expertTypeLinks.expertId, matching), nameMatches(name, contains)))
        .groupBy(expertTypes.slug, expertTypes.nameEn, expertTypes.nameUz, expertTypes.nameRu)
        .orderBy(desc(tally), asc(name))
        .limit(limit);
    }
    case 'family': {
      const name = localizedName(families, locale);
      const tally = holders(expertTypeLinks.expertId);
      return db
        .select({ value: families.slug, name, count: tally })
        .from(expertTypeLinks)
        .innerJoin(expertTypes, eq(expertTypes.slug, expertTypeLinks.typeSlug))
        .innerJoin(
          families,
          eq(families.slug, sql`coalesce(${expertTypes.parentSlug}, ${expertTypes.slug})`),
        )
        .where(and(inArray(expertTypeLinks.expertId, matching), nameMatches(name, contains)))
        .groupBy(families.slug, families.nameEn, families.nameUz, families.nameRu)
        .orderBy(desc(tally), asc(name))
        .limit(limit);
    }
    case 'category': {
      const name = localizedName(expertCategories, locale);
      const tally = sql<number>`count(${experts.id})`.mapWith(Number);
      return db
        .select({ value: expertCategories.id, name, count: tally })
        .from(experts)
        .innerJoin(expertCategories, eq(expertCategories.id, experts.categoryId))
        .where(and(...conditions, nameMatches(name, contains)))
        .groupBy(
          expertCategories.id,
          expertCategories.nameEn,
          expertCategories.nameUz,
          expertCategories.nameRu,
        )
        .orderBy(desc(tally), asc(name))
        .limit(limit);
    }
  }
}

/**
 * The values of `values` a facet can name, keeping the directory's own
 * validation: slugs for the taxonomy, UUIDs otherwise (anything else could
 * never match and would fail the cast).
 */
export function nameableValues(facet: ExpertFacet, values: readonly string[]): string[] {
  const unique = [...new Set(values)];
  return facet === 'role' || facet === 'family' ? unique : unique.filter(isUuid);
}

/**
 * Exactly the given values, counted under `conditions` with zero included,
 * by name (legacy facet `id=`): a selection that no longer matches anyone
 * keeps its name. The count joins from the value, never the reverse, so a
 * value nobody holds still yields its row.
 */
export function namedFacetQuery(
  db: Executor,
  facet: ExpertFacet,
  conditions: readonly SQL[],
  values: readonly string[],
  locale: Locale,
) {
  const matching = matchingExperts(db, conditions);
  if (isTermFacet(facet)) {
    const pairs = termPairs(db, facet);
    return db
      .select({ value: terms.id, name: terms.name, count: holders(pairs.expertId) })
      .from(terms)
      .leftJoin(pairs, and(eq(pairs.value, terms.id), inArray(pairs.expertId, matching)))
      .where(and(inArray(terms.id, [...values]), eq(terms.kind, TERM_FACET_KINDS[facet])))
      .groupBy(terms.id, terms.name)
      .orderBy(asc(terms.name), asc(terms.id));
  }
  switch (facet) {
    case 'role': {
      const name = localizedName(expertTypes, locale);
      return db
        .select({ value: expertTypes.slug, name, count: holders(expertTypeLinks.expertId) })
        .from(expertTypes)
        .leftJoin(
          expertTypeLinks,
          and(
            eq(expertTypeLinks.typeSlug, expertTypes.slug),
            inArray(expertTypeLinks.expertId, matching),
          ),
        )
        .where(inArray(expertTypes.slug, [...values]))
        .groupBy(expertTypes.slug, expertTypes.nameEn, expertTypes.nameUz, expertTypes.nameRu)
        .orderBy(asc(name), asc(expertTypes.slug));
    }
    case 'family': {
      const name = localizedName(families, locale);
      return db
        .select({ value: families.slug, name, count: holders(expertTypeLinks.expertId) })
        .from(families)
        .leftJoin(
          expertTypes,
          eq(sql`coalesce(${expertTypes.parentSlug}, ${expertTypes.slug})`, families.slug),
        )
        .leftJoin(
          expertTypeLinks,
          and(
            eq(expertTypeLinks.typeSlug, expertTypes.slug),
            inArray(expertTypeLinks.expertId, matching),
          ),
        )
        .where(and(inArray(families.slug, [...values]), isNull(families.parentSlug)))
        .groupBy(families.slug, families.nameEn, families.nameUz, families.nameRu)
        .orderBy(asc(name), asc(families.slug));
    }
    case 'category': {
      const name = localizedName(expertCategories, locale);
      return db
        .select({ value: expertCategories.id, name, count: holders(experts.id) })
        .from(expertCategories)
        .leftJoin(experts, and(eq(experts.categoryId, expertCategories.id), ...conditions))
        .where(inArray(expertCategories.id, [...values]))
        .groupBy(
          expertCategories.id,
          expertCategories.nameEn,
          expertCategories.nameUz,
          expertCategories.nameRu,
        )
        .orderBy(asc(name), asc(expertCategories.id));
    }
  }
}
