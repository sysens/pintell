import type { Database } from '@pintell/db';
import { type BackfillFilters, backfillPartitions, notices } from '@pintell/db/schema';
import {
  type BackfillSliceOutcome,
  COUNTRY_FILTER,
  METHOD_FILTER,
  type PartitionSpec,
  type PartitionState,
  type WorldBankFilters,
} from '@pintell/sources/worldbank';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { z } from 'zod';

import { DATABASE } from '../../infra/tokens.js';

/** Rows this slice wrote, added to the partition's running totals. */
export interface SliceCounts {
  readonly created: number;
  readonly updated: number;
  readonly unchanged: number;
}

/** The archive walk's checkpoints (L-02). */
export abstract class PartitionStore {
  abstract list(): Promise<PartitionState[]>;
  /** Countries already present in the World Bank mirror, for partition discovery. */
  abstract knownCountries(): Promise<string[]>;
  abstract create(specs: readonly PartitionSpec[], parentId: string | null): Promise<void>;
  abstract markRunning(key: string, leaseUntil: Date, now: Date): Promise<void>;
  abstract extendLease(key: string, leaseUntil: Date): Promise<void>;
  abstract saveOutcome(
    outcome: BackfillSliceOutcome,
    counts: SliceCounts,
    now: Date,
  ): Promise<void>;
}

const storedFiltersSchema = z.object({
  country: z.string().min(1).optional(),
  methodCode: z.string().min(1).optional(),
});

/**
 * The stored filters use our names; upstream's query parameters are the
 * source package's business. Converting at this boundary keeps a rename
 * upstream from rewriting every checkpoint row.
 */
export function toUpstreamFilters(stored: BackfillFilters): WorldBankFilters {
  const parsed = storedFiltersSchema.parse(stored);
  return {
    ...(parsed.country === undefined ? {} : { [COUNTRY_FILTER]: parsed.country }),
    ...(parsed.methodCode === undefined ? {} : { [METHOD_FILTER]: parsed.methodCode }),
  };
}

export function fromUpstreamFilters(filters: WorldBankFilters): BackfillFilters {
  const country = filters[COUNTRY_FILTER];
  const methodCode = filters[METHOD_FILTER];
  return {
    ...(country === undefined ? {} : { country }),
    ...(methodCode === undefined ? {} : { methodCode }),
  };
}

@Injectable()
export class DrizzlePartitionStore extends PartitionStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async list(): Promise<PartitionState[]> {
    const rows = await this.db.select().from(backfillPartitions);
    return rows.map((row) => ({
      key: row.id,
      kind: row.kind,
      label: row.label ?? row.id,
      filters: toUpstreamFilters(row.filters),
      status: row.status,
      nextOffset: row.nextOffset,
      upstreamTotal: row.total,
      updatedAt: row.updatedAt,
    }));
  }

  async knownCountries(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ country: notices.country })
      .from(notices)
      .where(and(eq(notices.source, 'worldbank'), isNotNull(notices.country)));
    return rows.flatMap((row) => (row.country === null ? [] : [row.country]));
  }

  async create(specs: readonly PartitionSpec[], parentId: string | null): Promise<void> {
    if (specs.length === 0) {
      return;
    }
    await this.db
      .insert(backfillPartitions)
      .values(
        specs.map((spec) => ({
          id: spec.key,
          kind: spec.kind,
          label: spec.label,
          filters: fromUpstreamFilters(spec.filters),
          parentId,
        })),
      )
      .onConflictDoNothing({ target: backfillPartitions.id });
  }

  async markRunning(key: string, leaseUntil: Date, now: Date): Promise<void> {
    await this.db
      .update(backfillPartitions)
      .set({
        status: 'running',
        leaseUntil,
        // ISO string + cast: the postgres-js driver cannot serialise a bare Date in a template.
        startedAt: sql`coalesce(${backfillPartitions.startedAt}, ${now.toISOString()}::timestamptz)`,
      })
      .where(eq(backfillPartitions.id, key));
  }

  async extendLease(key: string, leaseUntil: Date): Promise<void> {
    await this.db
      .update(backfillPartitions)
      .set({ leaseUntil })
      .where(eq(backfillPartitions.id, key));
  }

  async saveOutcome(outcome: BackfillSliceOutcome, counts: SliceCounts, now: Date): Promise<void> {
    const p = backfillPartitions;
    await this.db.transaction(async (tx) => {
      await tx
        .update(p)
        .set({
          status: outcome.status,
          nextOffset: outcome.nextOffset,
          total: outcome.upstreamTotal,
          pagesDone: sql`${p.pagesDone} + ${outcome.pagesDone}`,
          pagesFailed: sql`${p.pagesFailed} + ${outcome.pagesFailed}`,
          createdCount: sql`${p.createdCount} + ${counts.created}`,
          updatedCount: sql`${p.updatedCount} + ${counts.updated}`,
          unchangedCount: sql`${p.unchangedCount} + ${counts.unchanged}`,
          lastError: outcome.lastError,
          leaseUntil: null,
          completedAt: outcome.finishedPartition ? now : null,
        })
        .where(eq(p.id, outcome.partitionKey));
      if (outcome.children.length > 0) {
        await tx
          .insert(p)
          .values(
            outcome.children.map((spec) => ({
              id: spec.key,
              kind: spec.kind,
              label: spec.label,
              filters: fromUpstreamFilters(spec.filters),
              parentId: outcome.partitionKey,
            })),
          )
          .onConflictDoNothing({ target: p.id });
      }
    });
  }
}
