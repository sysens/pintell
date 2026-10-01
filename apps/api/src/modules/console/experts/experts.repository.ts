import { Injectable } from '@nestjs/common';
import type { ExpertListQuery } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import {
  expertCategories,
  expertLanguages,
  experts,
  expertTypeLinks,
  expertTypes,
  terms,
  users,
} from '@pintell/db/schema';
import { and, asc, eq, inArray, ne, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { toLimitOffset } from '../../../common/http/pagination.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll } from '../shared/sql.js';
import { experienceYears, expertFilterConditions, expertOrder } from './expert-filters.js';

export interface LocalizedNames {
  readonly nameEn: string;
  readonly nameUz: string;
  readonly nameRu: string;
}

export interface ExpertCardRow {
  readonly id: string;
  readonly fullName: string;
  readonly photoKey: string | null;
  readonly briefInfo: string | null;
  readonly categoryId: string;
  readonly category: LocalizedNames | null;
  readonly experienceYears: number | null;
  readonly updatedAt: Date;
}

export interface ExpertRow extends ExpertCardRow {
  readonly about: string | null;
  readonly contactInfo: string | null;
  readonly linkedinUrl: string | null;
  readonly identityKey: string;
  readonly addedById: string | null;
  readonly addedByName: string | null;
  readonly createdAt: Date;
}

export interface RoleLinkRow {
  readonly expertId: string;
  readonly slug: string;
  readonly role: LocalizedNames;
  readonly familySlug: string;
  readonly family: LocalizedNames;
}

export interface LanguageLinkRow {
  readonly expertId: string;
  readonly termId: string;
  readonly name: string;
}

const family = alias(expertTypes, 'expert_family');
const addedBy = alias(users, 'expert_added_by');

const cardColumns = {
  id: experts.id,
  fullName: experts.fullName,
  photoKey: experts.photoKey,
  briefInfo: experts.briefInfo,
  categoryId: experts.categoryId,
  categoryNameEn: expertCategories.nameEn,
  categoryNameUz: expertCategories.nameUz,
  categoryNameRu: expertCategories.nameRu,
  experienceYears,
  updatedAt: experts.updatedAt,
};

type CardSelection = {
  readonly [Key in Exclude<keyof ExpertCardRow, 'category'>]: ExpertCardRow[Key];
} & {
  readonly categoryNameEn: string | null;
  readonly categoryNameUz: string | null;
  readonly categoryNameRu: string | null;
};

function withCategory<Row extends CardSelection>(row: Row): Row & ExpertCardRow {
  const category =
    row.categoryNameEn === null || row.categoryNameUz === null || row.categoryNameRu === null
      ? null
      : { nameEn: row.categoryNameEn, nameUz: row.categoryNameUz, nameRu: row.categoryNameRu };
  return { ...row, category };
}

/** Reads of the expert directory for the console (L-53, L-55). */
@Injectable()
export class ExpertsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async list(query: ExpertListQuery): Promise<{ rows: ExpertCardRow[]; total: number }> {
    const where = and(...expertFilterConditions(query));
    const { limit, offset } = toLimitOffset(query);
    const [rows, totals] = await Promise.all([
      this.database.db
        .select(cardColumns)
        .from(experts)
        .leftJoin(expertCategories, eq(expertCategories.id, experts.categoryId))
        .where(where)
        .orderBy(...expertOrder(query.sort))
        .limit(limit)
        .offset(offset),
      this.database.db.select({ count: countAll() }).from(experts).where(where),
    ]);
    return { rows: rows.map(withCategory), total: totals[0]?.count ?? 0 };
  }

  async find(id: string): Promise<ExpertRow | null> {
    const [row] = await this.database.db
      .select({
        ...cardColumns,
        about: experts.about,
        contactInfo: experts.contactInfo,
        linkedinUrl: experts.linkedinUrl,
        identityKey: experts.identityKey,
        addedById: addedBy.id,
        addedByName: addedBy.fullName,
        createdAt: experts.createdAt,
      })
      .from(experts)
      .leftJoin(expertCategories, eq(expertCategories.id, experts.categoryId))
      .leftJoin(addedBy, eq(addedBy.id, experts.addedByUserId))
      .where(eq(experts.id, id))
      .limit(1);
    return row === undefined ? null : withCategory(row);
  }

  /** Experts sharing the name key or the canonical LinkedIn URL (duplicate check). */
  async matching(
    identityKey: string | null,
    linkedinUrl: string | null,
    excludeId: string | null,
  ): Promise<(ExpertCardRow & { identityKey: string; linkedinUrl: string | null })[]> {
    const clauses: SQL[] = [];
    if (identityKey !== null) {
      clauses.push(eq(experts.identityKey, identityKey));
    }
    if (linkedinUrl !== null) {
      clauses.push(eq(experts.linkedinUrl, linkedinUrl));
    }
    if (clauses.length === 0) {
      return [];
    }
    const rows = await this.database.db
      .select({
        ...cardColumns,
        identityKey: experts.identityKey,
        linkedinUrl: experts.linkedinUrl,
      })
      .from(experts)
      .leftJoin(expertCategories, eq(expertCategories.id, experts.categoryId))
      .where(and(or(...clauses), excludeId === null ? undefined : ne(experts.id, excludeId)))
      .orderBy(asc(experts.fullName))
      .limit(20);
    return rows.map(withCategory);
  }

  async roles(expertIds: readonly string[]): Promise<RoleLinkRow[]> {
    if (expertIds.length === 0) {
      return [];
    }
    const rows = await this.database.db
      .select({
        expertId: expertTypeLinks.expertId,
        slug: expertTypes.slug,
        roleEn: expertTypes.nameEn,
        roleUz: expertTypes.nameUz,
        roleRu: expertTypes.nameRu,
        familySlug: family.slug,
        familyEn: family.nameEn,
        familyUz: family.nameUz,
        familyRu: family.nameRu,
      })
      .from(expertTypeLinks)
      .innerJoin(expertTypes, eq(expertTypes.slug, expertTypeLinks.typeSlug))
      .innerJoin(family, eq(family.slug, expertTypes.parentSlug))
      .where(inArray(expertTypeLinks.expertId, [...expertIds]))
      .orderBy(asc(family.position), asc(expertTypes.position));
    return rows.map((row) => ({
      expertId: row.expertId,
      slug: row.slug,
      role: { nameEn: row.roleEn, nameUz: row.roleUz, nameRu: row.roleRu },
      familySlug: row.familySlug,
      family: { nameEn: row.familyEn, nameUz: row.familyUz, nameRu: row.familyRu },
    }));
  }

  async languages(expertIds: readonly string[]): Promise<LanguageLinkRow[]> {
    if (expertIds.length === 0) {
      return [];
    }
    return this.database.db
      .select({ expertId: expertLanguages.expertId, termId: terms.id, name: terms.name })
      .from(expertLanguages)
      .innerJoin(terms, eq(terms.id, expertLanguages.languageTermId))
      .where(inArray(expertLanguages.expertId, [...expertIds]))
      .orderBy(asc(expertLanguages.ordinal), sql`lower(${terms.name})`);
  }
}
