import { Injectable } from '@nestjs/common';
import type { ExpertDirectorySort, Locale } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import {
  expertCategories,
  expertEducations,
  expertExperiences,
  expertLanguages,
  experts,
  expertTermLinks,
  expertTypeLinks,
  expertTypes,
  terms,
} from '@pintell/db/schema';
import { and, asc, count, desc, eq, inArray, isNotNull, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { experienceSpanDays } from './expert-filters.js';
import type { CardBase, CardParts } from './expert-view.js';

const families = alias(expertTypes, 'families');
const jobTerms = alias(terms, 'job_terms');
const companyTerms = alias(terms, 'company_terms');
const regionTerms = alias(terms, 'region_terms');

function categoryName(locale: Locale): SQL<string> {
  switch (locale) {
    case 'uz':
      return sql<string>`coalesce(nullif(${expertCategories.nameUz}, ''), ${expertCategories.nameEn})`;
    case 'ru':
      return sql<string>`coalesce(nullif(${expertCategories.nameRu}, ''), ${expertCategories.nameEn})`;
    case 'en':
      return sql<string>`${expertCategories.nameEn}`;
  }
}

function orderOf(sort: ExpertDirectorySort): SQL[] {
  switch (sort) {
    case 'name':
      return [asc(experts.fullName), asc(experts.id)];
    case 'name_desc':
      return [desc(experts.fullName), asc(experts.id)];
    case 'updated':
      return [desc(experts.updatedAt), asc(experts.id)];
    case 'experience':
      return [sql`${experienceSpanDays} desc nulls last`, asc(experts.fullName), asc(experts.id)];
  }
}

/** The directory's list, its count and the parts of each card. */
@Injectable()
export class DirectoryRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  page(
    conditions: readonly SQL[],
    options: {
      readonly sort: ExpertDirectorySort;
      readonly limit: number;
      readonly offset: number;
      readonly locale: Locale;
    },
  ): Promise<CardBase[]> {
    return this.database.db
      .select(this.baseColumns(options.locale))
      .from(experts)
      .leftJoin(expertCategories, eq(expertCategories.id, experts.categoryId))
      .where(and(...conditions))
      .orderBy(...orderOf(options.sort))
      .limit(options.limit)
      .offset(options.offset)
      .then((rows) => rows.map(toBase));
  }

  async count(conditions: readonly SQL[]): Promise<number> {
    const [row] = await this.database.db
      .select({ value: count() })
      .from(experts)
      .where(and(...conditions));
    return row?.value ?? 0;
  }

  /**
   * What each card shows beyond its row: roles (with families), linked jobs
   * and skills, languages with level, every engagement (dated for the years
   * count, named for the latest job) and the degrees held.
   */
  async parts(expertIds: readonly string[]): Promise<CardParts> {
    if (expertIds.length === 0) {
      return { roles: [], terms: [], languages: [], periods: [], degrees: [] };
    }
    const ids = [...expertIds];
    const db = this.database.db;
    const [roles, linked, languages, periods, degrees] = await Promise.all([
      db
        .select({
          expertId: expertTypeLinks.expertId,
          slug: expertTypes.slug,
          nameEn: expertTypes.nameEn,
          nameUz: expertTypes.nameUz,
          nameRu: expertTypes.nameRu,
          familySlug: families.slug,
          familyNameEn: families.nameEn,
          familyNameUz: families.nameUz,
          familyNameRu: families.nameRu,
        })
        .from(expertTypeLinks)
        .innerJoin(expertTypes, eq(expertTypes.slug, expertTypeLinks.typeSlug))
        .leftJoin(families, eq(families.slug, expertTypes.parentSlug))
        .where(inArray(expertTypeLinks.expertId, ids))
        .orderBy(asc(families.position), asc(expertTypes.position)),
      db
        .select({
          expertId: expertTermLinks.expertId,
          id: terms.id,
          name: terms.name,
          kind: terms.kind,
        })
        .from(expertTermLinks)
        .innerJoin(terms, eq(terms.id, expertTermLinks.termId))
        .where(and(inArray(expertTermLinks.expertId, ids), inArray(terms.kind, ['job', 'skill'])))
        .orderBy(asc(terms.name)),
      db
        .select({
          expertId: expertLanguages.expertId,
          id: terms.id,
          name: terms.name,
          level: expertLanguages.level,
          proficiency: expertLanguages.proficiency,
        })
        .from(expertLanguages)
        .innerJoin(terms, eq(terms.id, expertLanguages.languageTermId))
        .where(inArray(expertLanguages.expertId, ids))
        .orderBy(asc(expertLanguages.ordinal)),
      db
        .select({
          expertId: expertExperiences.expertId,
          startDate: expertExperiences.startDate,
          endDate: expertExperiences.endDate,
          jobId: jobTerms.id,
          jobName: jobTerms.name,
          companyId: companyTerms.id,
          companyName: companyTerms.name,
          regionId: regionTerms.id,
          regionName: regionTerms.name,
        })
        .from(expertExperiences)
        .leftJoin(jobTerms, eq(jobTerms.id, expertExperiences.jobTermId))
        .leftJoin(companyTerms, eq(companyTerms.id, expertExperiences.organizationTermId))
        .leftJoin(regionTerms, eq(regionTerms.id, expertExperiences.regionTermId))
        .where(inArray(expertExperiences.expertId, ids)),
      db
        .select({
          expertId: expertEducations.expertId,
          degree: expertEducations.degree,
          fieldOfStudy: expertEducations.fieldOfStudy,
          institutionId: terms.id,
          institutionName: terms.name,
        })
        .from(expertEducations)
        .leftJoin(terms, eq(terms.id, expertEducations.institutionTermId))
        .where(and(inArray(expertEducations.expertId, ids), isNotNull(expertEducations.degree))),
    ]);
    return { roles, terms: linked, languages, periods, degrees };
  }

  /**
   * The first `perRole` experts of each role (most recently updated first) and
   * each role's directory size, in one query: a window per role rather than
   * one query per position.
   */
  async byRoles(
    roleSlugs: readonly string[],
    perRole: number,
    locale: Locale,
  ): Promise<{ roleSlug: string; total: number; expert: CardBase }[]> {
    if (roleSlugs.length === 0) {
      return [];
    }
    const ranked = this.database.db
      .select({
        roleSlug: expertTypeLinks.typeSlug,
        expertId: expertTypeLinks.expertId,
        rank: sql<number>`row_number() over (partition by ${expertTypeLinks.typeSlug} order by ${experts.updatedAt} desc, ${experts.id})`.as(
          'rank',
        ),
        total: sql<number>`count(*) over (partition by ${expertTypeLinks.typeSlug})`.as('total'),
      })
      .from(expertTypeLinks)
      .innerJoin(experts, eq(experts.id, expertTypeLinks.expertId))
      .where(inArray(expertTypeLinks.typeSlug, [...roleSlugs]))
      .as('ranked');
    const rows = await this.database.db
      .select({
        roleSlug: ranked.roleSlug,
        total: sql<number>`${ranked.total}`.mapWith(Number),
        ...this.baseColumns(locale),
      })
      .from(ranked)
      .innerJoin(experts, eq(experts.id, ranked.expertId))
      .leftJoin(expertCategories, eq(expertCategories.id, experts.categoryId))
      .where(sql`${ranked.rank} <= ${perRole}`)
      .orderBy(asc(ranked.roleSlug), asc(ranked.rank));
    return rows.map((row) => ({ roleSlug: row.roleSlug, total: row.total, expert: toBase(row) }));
  }

  private baseColumns(locale: Locale) {
    return {
      id: experts.id,
      fullName: experts.fullName,
      photoKey: experts.photoKey,
      briefInfo: experts.briefInfo,
      linkedinUrl: experts.linkedinUrl,
      categoryId: expertCategories.id,
      categoryName: categoryName(locale),
      updatedAt: experts.updatedAt,
    };
  }
}

function toBase(row: {
  id: string;
  fullName: string;
  photoKey: string | null;
  briefInfo: string | null;
  linkedinUrl: string | null;
  categoryId: string | null;
  categoryName: string | null;
  updatedAt: Date;
}): CardBase {
  return {
    id: row.id,
    fullName: row.fullName,
    photoKey: row.photoKey,
    briefInfo: row.briefInfo,
    linkedinUrl: row.linkedinUrl,
    category: row.categoryId === null ? null : { id: row.categoryId, name: row.categoryName ?? '' },
    updatedAt: row.updatedAt,
  };
}
