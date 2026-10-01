import { Inject, Injectable } from '@nestjs/common';
import {
  type CreateRequirementKeyBody,
  defaultRequirementGroup,
  type MergeRequirementKeyBody,
  type MergeRequirementKeyResponse,
  type RequirementKeyDefinition,
  type RequirementKeyListQuery,
  type RequirementKeyListResponse,
  type UpdateRequirementKeyBody,
} from '@pintell/contracts';

import { notFound } from '../../../common/errors/app-error.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { conflict, invalidField } from '../shared/errors.js';
import { type KeyRow, RequirementKeysRepository } from './requirement-keys.repository.js';
import type { AuditWriter, CacheInvalidator } from './requirements.service.js';

export type KeyStore = Pick<
  RequirementKeysRepository,
  'transaction' | 'list' | 'find' | 'insert' | 'update' | 'setActive' | 'delete' | 'repoint'
>;

/**
 * The vocabulary as the contract shows it. The table stores no section yet: a
 * canonical key's section comes from the contracts map and every other key
 * reads `other`.
 */
export function toKeyDefinition(row: KeyRow): RequirementKeyDefinition {
  return {
    key: row.key,
    labels: { uz: row.labelUz, en: row.labelEn, ru: row.labelRu },
    description: row.description,
    group: defaultRequirementGroup(row.key),
    isCanonical: row.isCanonical,
    active: row.active,
    usage: row.usage,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const immutable = (): Error =>
  conflict('Canonical requirement keys keep their labels; they can only be deactivated.');

/** The section is not stored (see `toKeyDefinition`): only the no-op value passes. */
function assertStorableGroup(key: string, group: string | undefined): void {
  if (group !== undefined && group !== defaultRequirementGroup(key)) {
    throw invalidField('group', 'unsupported', 'A runtime key is filed under `other` for now.');
  }
}

/** Requirement-key vocabulary: list, create, edit, delete, merge (R9, L-33 write side). */
@Injectable()
export class RequirementKeysService {
  constructor(
    @Inject(RequirementKeysRepository) private readonly keys: KeyStore,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @Inject(CacheService) private readonly cache: CacheInvalidator,
  ) {}

  async list(query: RequirementKeyListQuery): Promise<RequirementKeyListResponse> {
    const rows = await this.keys.list({
      ...(query.q === undefined ? {} : { q: query.q }),
      ...(query.pendingOnly === undefined ? {} : { pendingOnly: query.pendingOnly }),
      ...(query.includeInactive === undefined ? {} : { includeInactive: query.includeInactive }),
    });
    const items = rows
      .map(toKeyDefinition)
      .filter((item) => query.group === undefined || item.group === query.group);
    return { items };
  }

  async create(
    body: CreateRequirementKeyBody,
    actor: ConsoleActor,
  ): Promise<RequirementKeyDefinition> {
    assertStorableGroup(body.key, body.group);
    await this.keys.transaction(async (tx) => {
      const created = await this.keys.insert(
        body.key,
        { labels: body.labels, description: body.description },
        tx,
      );
      if (!created) {
        throw conflict('This requirement key already exists.');
      }
      await this.audit.record(
        auditEntry(actor, {
          action: 'requirement_key.create',
          targetType: 'requirement_key',
          targetId: body.key,
          metadata: { labels: body.labels, description: body.description },
        }),
        tx,
      );
    });
    return this.load(body.key);
  }

  /**
   * Labels and description of a runtime key, and whether any key is offered
   * to the model. A deactivated key stays on the requirements that use it and
   * can be activated again; extraction stops offering it on the next pass.
   */
  async update(
    key: string,
    body: UpdateRequirementKeyBody,
    actor: ConsoleActor,
  ): Promise<RequirementKeyDefinition> {
    const before = await this.loadRow(key);
    if (before.isCanonical && (body.labels !== undefined || body.description !== undefined)) {
      throw immutable();
    }
    assertStorableGroup(key, body.group);
    const labels = body.labels ?? { uz: before.labelUz, en: before.labelEn, ru: before.labelRu };
    const description = body.description === undefined ? before.description : body.description;
    const relabelled =
      labels.en !== before.labelEn ||
      labels.uz !== before.labelUz ||
      labels.ru !== before.labelRu ||
      description !== before.description;
    const active = body.active ?? before.active;
    if (relabelled || active !== before.active) {
      await this.keys.transaction(async (tx) => {
        if (relabelled) {
          await this.keys.update(key, { labels, description }, tx);
          await this.audit.record(
            auditEntry(actor, {
              action: 'requirement_key.update',
              targetType: 'requirement_key',
              targetId: key,
              metadata: {
                before: {
                  labels: { uz: before.labelUz, en: before.labelEn, ru: before.labelRu },
                  description: before.description,
                },
                after: { labels, description },
              },
            }),
            tx,
          );
        }
        if (active !== before.active) {
          await this.keys.setActive(key, active, tx);
          await this.audit.record(
            auditEntry(actor, {
              action: active ? 'requirement_key.activate' : 'requirement_key.deactivate',
              targetType: 'requirement_key',
              targetId: key,
              metadata: { usage: before.usage, canonical: before.isCanonical },
            }),
            tx,
          );
        }
      });
    }
    if (relabelled) {
      await this.cache.invalidateTags(['tenders']);
    }
    return this.load(key);
  }

  /** Only an unused runtime key; a key already gone is a success (idempotent). */
  async remove(key: string, actor: ConsoleActor): Promise<void> {
    const before = await this.keys.find(key);
    if (before === null) {
      return;
    }
    if (before.isCanonical) {
      throw immutable();
    }
    if (before.usage > 0) {
      throw conflict('Requirements still use this key; merge it into another key instead.');
    }
    await this.keys.transaction(async (tx) => {
      if (await this.keys.delete(key, tx)) {
        await this.audit.record(
          auditEntry(actor, {
            action: 'requirement_key.delete',
            targetType: 'requirement_key',
            targetId: key,
          }),
          tx,
        );
      }
    });
  }

  /**
   * Re-files every requirement of `key` under `body.into` and deletes `key`,
   * in one transaction. The source row is locked first, so no new requirement
   * can take the key between the re-point and the delete.
   */
  async merge(
    key: string,
    body: MergeRequirementKeyBody,
    actor: ConsoleActor,
  ): Promise<MergeRequirementKeyResponse> {
    if (body.into === key) {
      throw invalidField('into', 'invalid_value', 'A key cannot be merged into itself.');
    }
    const moved = await this.keys.transaction(async (tx) => {
      const source = await this.keys.find(key, tx, true);
      if (source === null) {
        throw notFound('The requirement key does not exist.');
      }
      if (source.isCanonical) {
        throw immutable();
      }
      if ((await this.keys.find(body.into, tx)) === null) {
        throw notFound('The key to merge into does not exist.');
      }
      const count = await this.keys.repoint(key, body.into, tx);
      await this.keys.delete(key, tx);
      await this.audit.record(
        auditEntry(actor, {
          action: 'requirement_key.merge',
          targetType: 'requirement_key',
          targetId: key,
          metadata: { into: body.into, moved: count },
        }),
        tx,
      );
      return count;
    });
    await this.cache.invalidateTags(['tenders']);
    return { moved, into: await this.load(body.into) };
  }

  private async loadRow(key: string): Promise<KeyRow> {
    const row = await this.keys.find(key);
    if (row === null) {
      throw notFound('The requirement key does not exist.');
    }
    return row;
  }

  private async load(key: string): Promise<RequirementKeyDefinition> {
    return toKeyDefinition(await this.loadRow(key));
  }
}
