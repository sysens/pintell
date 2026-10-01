import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import {
  type CreateExpertCategoryBody,
  type DeleteExpertCategoryResponse,
  type ExpertCategory,
  type ExpertCategoryListResponse,
  ensureError,
  type Locale,
  type UpdateExpertCategoryBody,
} from '@pintell/contracts';

import { AppError, notFound } from '../../../common/errors/app-error.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { isUniqueViolation } from '../shared/errors.js';
import { type CategoryRow, ExpertCategoriesRepository } from './expert-categories.repository.js';
import { nameIn } from './expert-mapping.js';
import type { AuditWriter, CacheInvalidator } from './experts.service.js';
import { categorySlug } from './identity.js';

export type CategoryStore = Pick<
  ExpertCategoriesRepository,
  'transaction' | 'list' | 'find' | 'nameTaken' | 'insert' | 'update' | 'deleteIfUnused'
>;

export function toExpertCategory(row: CategoryRow, locale: Locale): ExpertCategory {
  return {
    id: row.id,
    name: nameIn(row, locale),
    isActive: row.isActive,
    position: Math.max(0, row.position),
    expertCount: row.expertCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const categoryExists = (): AppError => new AppError('category_exists', 409);

/**
 * Expert categories (L-52). Names are shown in the request's language; a new
 * category starts with the same name in all three. A category still carried by
 * an expert is deactivated instead of deleted, and the answer says which.
 */
@Injectable()
export class ExpertCategoriesService {
  constructor(
    @Inject(ExpertCategoriesRepository) private readonly categories: CategoryStore,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @Inject(CacheService) private readonly cache: CacheInvalidator,
  ) {}

  async list(locale: Locale): Promise<ExpertCategoryListResponse> {
    return { items: (await this.categories.list()).map((row) => toExpertCategory(row, locale)) };
  }

  async create(
    body: CreateExpertCategoryBody,
    actor: ConsoleActor,
    locale: Locale,
  ): Promise<ExpertCategory> {
    const slug = categorySlug(body.name, randomUUID().slice(0, 8));
    if (await this.categories.nameTaken(body.name, slug, null)) {
      throw categoryExists();
    }
    const id = await this.guarded(() =>
      this.categories.transaction(async (tx) => {
        const created = await this.categories.insert({ slug, ...body }, tx);
        await this.audit.record(
          auditEntry(actor, {
            action: 'expert_category.create',
            targetType: 'expert_category',
            targetId: created,
            metadata: { name: body.name, isActive: body.isActive, position: body.position },
          }),
          tx,
        );
        return created;
      }),
    );
    await this.cache.invalidateTags(['experts']);
    return this.load(id, locale);
  }

  async update(
    id: string,
    body: UpdateExpertCategoryBody,
    actor: ConsoleActor,
    locale: Locale,
  ): Promise<ExpertCategory> {
    const before = await this.loadRow(id);
    const renamed = body.name !== undefined && body.name !== nameIn(before, locale);
    if (renamed && (await this.categories.nameTaken(body.name ?? '', null, id))) {
      throw categoryExists();
    }
    await this.guarded(() =>
      this.categories.transaction(async (tx) => {
        await this.categories.update(
          id,
          {
            ...(renamed && body.name !== undefined ? { name: { locale, value: body.name } } : {}),
            ...(body.isActive === undefined ? {} : { isActive: body.isActive }),
            ...(body.position === undefined ? {} : { position: body.position }),
          },
          tx,
        );
        await this.audit.record(
          auditEntry(actor, {
            action: 'expert_category.update',
            targetType: 'expert_category',
            targetId: id,
            metadata: {
              name: renamed
                ? { before: nameIn(before, locale), after: body.name ?? null, locale }
                : null,
              isActive: { before: before.isActive, after: body.isActive ?? before.isActive },
              position: { before: before.position, after: body.position ?? before.position },
            },
          }),
          tx,
        );
      }),
    );
    await this.cache.invalidateTags(['experts']);
    return this.load(id, locale);
  }

  /** Delete when unused, deactivate when in use; a category already gone reads `deleted`. */
  async remove(
    id: string,
    actor: ConsoleActor,
    locale: Locale,
  ): Promise<DeleteExpertCategoryResponse> {
    const outcome = await this.categories.transaction(async (tx) => {
      const result = await this.categories.deleteIfUnused(id, tx);
      if (result === 'in_use') {
        await this.categories.update(id, { isActive: false }, tx);
      }
      if (result !== 'missing') {
        await this.audit.record(
          auditEntry(actor, {
            action: result === 'deleted' ? 'expert_category.delete' : 'expert_category.deactivate',
            targetType: 'expert_category',
            targetId: id,
          }),
          tx,
        );
      }
      return result;
    });
    await this.cache.invalidateTags(['experts']);
    if (outcome === 'in_use') {
      return { outcome: 'deactivated', category: await this.load(id, locale) };
    }
    return { outcome: 'deleted' };
  }

  /** The unique slug is the last word on a name race the pre-check lost. */
  private async guarded<Result>(work: () => Promise<Result>): Promise<Result> {
    try {
      return await work();
    } catch (error) {
      const failure = ensureError(error);
      throw isUniqueViolation(failure) ? categoryExists() : failure;
    }
  }

  private async loadRow(id: string): Promise<CategoryRow> {
    const row = await this.categories.find(id);
    if (row === null) {
      throw notFound('The category does not exist.');
    }
    return row;
  }

  private async load(id: string, locale: Locale): Promise<ExpertCategory> {
    return toExpertCategory(await this.loadRow(id), locale);
  }
}
