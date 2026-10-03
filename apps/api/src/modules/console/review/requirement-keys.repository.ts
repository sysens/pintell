import { Injectable } from '@nestjs/common';
import type { LocalizedText } from '@pintell/contracts';
import { type DatabaseHandle, type Executor, qualified } from '@pintell/db';
import { requirementKeys, requirements } from '@pintell/db/schema';
import { and, asc, eq, like, not, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { matchesText } from '../shared/sql.js';

export interface KeyRow {
  readonly key: string;
  readonly labelEn: string;
  readonly labelUz: string;
  readonly labelRu: string;
  readonly description: string | null;
  readonly isCanonical: boolean;
  readonly active: boolean;
  readonly usage: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface KeyFilters {
  readonly q?: string;
  readonly pendingOnly?: boolean;
  readonly includeInactive?: boolean;
}

export interface KeyWrite {
  readonly labels: LocalizedText;
  readonly description: string | null;
}

const keyColumns = {
  key: requirementKeys.key,
  labelEn: requirementKeys.labelEn,
  labelUz: requirementKeys.labelUz,
  labelRu: requirementKeys.labelRu,
  description: requirementKeys.description,
  isCanonical: requirementKeys.isCanonical,
  active: requirementKeys.active,
  usage:
    sql<number>`(select count(*) from ${requirements} where ${requirements.key} = ${qualified(requirementKeys.key)})`.mapWith(
      Number,
    ),
  createdAt: requirementKeys.createdAt,
  updatedAt: requirementKeys.updatedAt,
};

/** The requirement-key vocabulary (R9). Hundreds of rows at most: listed whole. */
@Injectable()
export class RequirementKeysRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async list(filters: KeyFilters): Promise<KeyRow[]> {
    const conditions: SQL[] = [];
    if (filters.q !== undefined) {
      conditions.push(
        matchesText(filters.q, [
          requirementKeys.key,
          requirementKeys.labelEn,
          requirementKeys.labelUz,
          requirementKeys.labelRu,
        ]),
      );
    }
    if (filters.pendingOnly === true) {
      conditions.push(like(requirementKeys.key, 'other:%'), not(requirementKeys.isCanonical));
    }
    if (filters.includeInactive !== true) {
      conditions.push(eq(requirementKeys.active, true));
    }
    return this.database.db
      .select(keyColumns)
      .from(requirementKeys)
      .where(and(...conditions))
      .orderBy(asc(requirementKeys.key));
  }

  /** With `forUpdate`, the row is locked: new requirements cannot reference it meanwhile. */
  async find(
    key: string,
    executor: Executor = this.database.db,
    forUpdate = false,
  ): Promise<KeyRow | null> {
    const query = executor
      .select(keyColumns)
      .from(requirementKeys)
      .where(eq(requirementKeys.key, key))
      .limit(1);
    const [row] = forUpdate ? await query.for('update', { of: requirementKeys }) : await query;
    return row ?? null;
  }

  /** Inserts a runtime key; returns false when the key already exists. */
  async insert(key: string, write: KeyWrite, executor: Executor): Promise<boolean> {
    const created = await executor
      .insert(requirementKeys)
      .values({
        key,
        labelEn: write.labels.en,
        labelUz: write.labels.uz,
        labelRu: write.labels.ru,
        description: write.description,
        isCanonical: false,
      })
      .onConflictDoNothing({ target: requirementKeys.key })
      .returning({ key: requirementKeys.key });
    return created.length > 0;
  }

  async update(key: string, write: KeyWrite, executor: Executor): Promise<void> {
    await executor
      .update(requirementKeys)
      .set({
        labelEn: write.labels.en,
        labelUz: write.labels.uz,
        labelRu: write.labels.ru,
        description: write.description,
      })
      .where(and(eq(requirementKeys.key, key), not(requirementKeys.isCanonical)));
  }

  /** Any key, canonical included: deactivating only stops offering it to the model. */
  async setActive(key: string, active: boolean, executor: Executor): Promise<void> {
    await executor.update(requirementKeys).set({ active }).where(eq(requirementKeys.key, key));
  }

  async delete(key: string, executor: Executor): Promise<boolean> {
    const deleted = await executor
      .delete(requirementKeys)
      .where(and(eq(requirementKeys.key, key), not(requirementKeys.isCanonical)))
      .returning({ key: requirementKeys.key });
    return deleted.length > 0;
  }

  /** Re-files every requirement under `into`; returns how many moved. */
  async repoint(from: string, into: string, executor: Executor): Promise<number> {
    const moved = await executor
      .update(requirements)
      .set({ key: into })
      .where(eq(requirements.key, from))
      .returning({ id: requirements.id });
    return moved.length;
  }
}
