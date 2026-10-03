import { Injectable } from '@nestjs/common';
import type { Locale } from '@pintell/contracts';
import { type DatabaseHandle, type Executor, qualified } from '@pintell/db';
import { expertCategories, experts } from '@pintell/db/schema';
import { and, asc, eq, ne, or, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';

export interface CategoryRow {
  readonly id: string;
  readonly slug: string;
  readonly nameEn: string;
  readonly nameUz: string;
  readonly nameRu: string;
  readonly isActive: boolean;
  readonly position: number;
  readonly expertCount: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CategoryChange {
  readonly name?: { readonly locale: Locale; readonly value: string };
  readonly isActive?: boolean;
  readonly position?: number;
}

const categoryColumns = {
  id: expertCategories.id,
  slug: expertCategories.slug,
  nameEn: expertCategories.nameEn,
  nameUz: expertCategories.nameUz,
  nameRu: expertCategories.nameRu,
  isActive: expertCategories.isActive,
  position: expertCategories.position,
  expertCount:
    sql<number>`(select count(*) from ${experts} where ${experts.categoryId} = ${qualified(expertCategories.id)})`.mapWith(
      Number,
    ),
  createdAt: expertCategories.createdAt,
  updatedAt: expertCategories.updatedAt,
};

const NAME_COLUMNS = {
  en: expertCategories.nameEn,
  uz: expertCategories.nameUz,
  ru: expertCategories.nameRu,
} as const;

/** The seats experts are filed under (L-52): operator-owned, deactivated rather than deleted. */
@Injectable()
export class ExpertCategoriesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async list(): Promise<CategoryRow[]> {
    return this.database.db
      .select(categoryColumns)
      .from(expertCategories)
      .orderBy(asc(expertCategories.position), asc(expertCategories.nameEn));
  }

  async find(id: string, executor: Executor = this.database.db): Promise<CategoryRow | null> {
    const [row] = await executor
      .select(categoryColumns)
      .from(expertCategories)
      .where(eq(expertCategories.id, id))
      .limit(1);
    return row ?? null;
  }

  /** Another category already named `name` (case-folded, in any language) or slugged `slug`. */
  async nameTaken(name: string, slug: string | null, excludeId: string | null): Promise<boolean> {
    const folded = name.toLowerCase();
    const clauses: SQL[] = Object.values(NAME_COLUMNS).map(
      (column) => sql`lower(${column}) = ${folded}`,
    );
    if (slug !== null) {
      clauses.push(eq(expertCategories.slug, slug));
    }
    const [row] = await this.database.db
      .select({ id: expertCategories.id })
      .from(expertCategories)
      .where(
        and(or(...clauses), excludeId === null ? undefined : ne(expertCategories.id, excludeId)),
      )
      .limit(1);
    return row !== undefined;
  }

  async insert(
    values: { slug: string; name: string; isActive: boolean; position: number },
    executor: Executor,
  ): Promise<string> {
    const [row] = await executor
      .insert(expertCategories)
      .values({
        slug: values.slug,
        nameEn: values.name,
        nameUz: values.name,
        nameRu: values.name,
        isActive: values.isActive,
        position: values.position,
      })
      .returning({ id: expertCategories.id });
    if (row === undefined) {
      throw new Error('expert category insert returned no row');
    }
    return row.id;
  }

  /** The name is written in the operator's language only; the other two keep theirs. */
  async update(id: string, change: CategoryChange, executor: Executor): Promise<void> {
    const set: {
      nameEn?: string;
      nameUz?: string;
      nameRu?: string;
      isActive?: boolean;
      position?: number;
    } = {};
    if (change.name !== undefined) {
      const key = ({ en: 'nameEn', uz: 'nameUz', ru: 'nameRu' } as const)[change.name.locale];
      set[key] = change.name.value;
    }
    if (change.isActive !== undefined) {
      set.isActive = change.isActive;
    }
    if (change.position !== undefined) {
      set.position = change.position;
    }
    if (Object.keys(set).length > 0) {
      await executor.update(expertCategories).set(set).where(eq(expertCategories.id, id));
    }
  }

  /** Deletes the category unless an expert uses it; returns what happened. */
  async deleteIfUnused(id: string, executor: Executor): Promise<'deleted' | 'in_use' | 'missing'> {
    const [row] = await executor
      .select({ id: expertCategories.id })
      .from(expertCategories)
      .where(eq(expertCategories.id, id))
      .for('update');
    if (row === undefined) {
      return 'missing';
    }
    const [used] = await executor
      .select({ id: experts.id })
      .from(experts)
      .where(eq(experts.categoryId, id))
      .limit(1);
    if (used !== undefined) {
      return 'in_use';
    }
    await executor.delete(expertCategories).where(eq(expertCategories.id, id));
    return 'deleted';
  }
}
