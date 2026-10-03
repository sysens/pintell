import { Injectable } from '@nestjs/common';
import type { ExpertFacet } from '@pintell/contracts';
import { type DatabaseHandle, qualified } from '@pintell/db';
import { expertCategories, experts, expertTypeLinks, expertTypes } from '@pintell/db/schema';
import { asc, eq, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import {
  countedFacetQuery,
  type FacetOptions,
  namedFacetQuery,
  nameableValues,
} from './facet-queries.js';

export interface FacetRow {
  readonly value: string;
  readonly name: string;
  readonly count: number;
}

export interface TaxonomyRow {
  readonly slug: string;
  readonly parentSlug: string | null;
  readonly nameEn: string;
  readonly nameUz: string;
  readonly nameRu: string;
  readonly expertCount: number;
}

export interface CategoryCountRow {
  readonly id: string;
  readonly nameEn: string;
  readonly nameUz: string;
  readonly nameRu: string;
  readonly expertCount: number;
}

/** Facet counts under the other active filters, and the taxonomy with its sizes. */
@Injectable()
export class FacetsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /**
   * The facet's values under `conditions`: the most held ones, or — when
   * `values` names some — exactly those, zero counts included.
   */
  async facet(
    facet: ExpertFacet,
    conditions: readonly SQL[],
    options: FacetOptions & { readonly values: readonly string[] | undefined },
  ): Promise<FacetRow[]> {
    if (options.values === undefined) {
      return countedFacetQuery(this.database.db, facet, conditions, options);
    }
    const values = nameableValues(facet, options.values);
    if (values.length === 0) {
      return [];
    }
    return namedFacetQuery(this.database.db, facet, conditions, values, options.locale);
  }

  /** Families and roles in the source list's order, each with its directory size. */
  taxonomy(): Promise<TaxonomyRow[]> {
    const tally =
      sql<number>`(select count(*) from ${expertTypeLinks} where ${expertTypeLinks.typeSlug} = ${qualified(expertTypes.slug)})`.mapWith(
        Number,
      );
    return this.database.db
      .select({
        slug: expertTypes.slug,
        parentSlug: expertTypes.parentSlug,
        nameEn: expertTypes.nameEn,
        nameUz: expertTypes.nameUz,
        nameRu: expertTypes.nameRu,
        expertCount: tally,
      })
      .from(expertTypes)
      .orderBy(asc(expertTypes.position), asc(expertTypes.slug));
  }

  /** Active categories only; a deactivated one is kept for history, not offered. */
  categories(): Promise<CategoryCountRow[]> {
    const tally =
      sql<number>`(select count(*) from ${experts} where ${experts.categoryId} = ${qualified(expertCategories.id)})`.mapWith(
        Number,
      );
    return this.database.db
      .select({
        id: expertCategories.id,
        nameEn: expertCategories.nameEn,
        nameUz: expertCategories.nameUz,
        nameRu: expertCategories.nameRu,
        expertCount: tally,
      })
      .from(expertCategories)
      .where(eq(expertCategories.isActive, true))
      .orderBy(asc(expertCategories.position), asc(expertCategories.nameEn));
  }
}
