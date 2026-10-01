import type { Partition, PartitionKind } from '@pintell/contracts';
import type { BackfillFilters } from '@pintell/db/schema';
import { z } from 'zod';

import {
  partitionProgressPercent,
  RECENT_PARTITION_KEY,
  reachableTotal,
  WORLD_BANK_MAX_OFFSET,
} from '../shared/archive-progress.js';

/** A partition to create. Filters use the stored names (`country`, `methodCode`). */
export interface PartitionSpec {
  readonly key: string;
  readonly kind: PartitionKind;
  readonly label: string;
  readonly filters: BackfillFilters;
}

export interface PartitionPlanOptions {
  readonly existingKeys: ReadonlySet<string>;
  /** World Bank countries already present in the mirror. */
  readonly knownCountries: Iterable<string>;
  readonly focusOnly: boolean;
  readonly focusCountries: readonly string[];
}

export function countryPartitionKey(country: string): string {
  return `country:${country}`;
}

/**
 * The partitions that should exist but do not yet — ported from
 * `planMissingPartitions` in `@pintell/sources/worldbank` (the worker runs the
 * same plan before every slice). Under focus-only ingestion the focus countries
 * are seeded outright and the unfiltered `recent` walk is not created: bounded,
 * it stores a few percent of what it fetches, all of which the country
 * partitions fetch anyway.
 */
export function planMissingPartitions(options: PartitionPlanOptions): PartitionSpec[] {
  const planned: PartitionSpec[] = [];
  if (!options.focusOnly && !options.existingKeys.has(RECENT_PARTITION_KEY)) {
    planned.push({
      key: RECENT_PARTITION_KEY,
      kind: 'recent',
      label: 'Newest notices (unfiltered)',
      filters: {},
    });
  }
  const countries = new Set<string>();
  const sources: Iterable<string>[] = [options.knownCountries];
  if (options.focusOnly) {
    sources.push(options.focusCountries);
  }
  for (const source of sources) {
    for (const name of source) {
      const country = name.trim();
      if (country !== '') {
        countries.add(country);
      }
    }
  }
  for (const country of [...countries].sort()) {
    const key = countryPartitionKey(country);
    if (!options.existingKeys.has(key)) {
      planned.push({ key, kind: 'country', label: country, filters: { country } });
    }
  }
  return planned;
}

const storedFiltersSchema = z.object({
  country: z.string().min(1).optional(),
  methodCode: z.string().min(1).optional(),
});

/** Stored JSONB filters as the contract's string map; unknown shapes show as no filters. */
export function partitionFilters(stored: BackfillFilters): Record<string, string> {
  const parsed = storedFiltersSchema.safeParse(stored);
  if (!parsed.success) {
    return {};
  }
  const filters: Record<string, string> = {};
  if (parsed.data.country !== undefined) {
    filters.country = parsed.data.country;
  }
  if (parsed.data.methodCode !== undefined) {
    filters.methodCode = parsed.data.methodCode;
  }
  return filters;
}

export interface PartitionRow {
  readonly id: string;
  readonly kind: PartitionKind;
  readonly label: string | null;
  readonly filters: BackfillFilters;
  readonly status: Partition['status'];
  readonly nextOffset: number;
  readonly total: number | null;
  readonly pagesDone: number;
  readonly pagesFailed: number;
  readonly createdCount: number;
  readonly updatedCount: number;
  readonly unchangedCount: number;
  readonly lastError: string | null;
  readonly leaseUntil: Date | null;
  readonly startedAt: Date | null;
  readonly completedAt: Date | null;
  readonly updatedAt: Date;
}

/** The stored checkpoint as the console lists it; the key is the row's id. */
export function toPartition(row: PartitionRow): Partition {
  const progress = { key: row.id, status: row.status, nextOffset: row.nextOffset };
  return {
    id: row.id,
    key: row.id,
    kind: row.kind,
    label: row.label ?? row.id,
    filters: partitionFilters(row.filters),
    status: row.status,
    nextOffset: Math.max(0, row.nextOffset),
    upstreamTotal: row.total === null ? null : Math.max(0, row.total),
    reachableTotal: reachableTotal(
      row.total === null ? null : Math.max(0, row.total),
      WORLD_BANK_MAX_OFFSET,
    ),
    progressPercent: partitionProgressPercent(
      { ...progress, upstreamTotal: row.total },
      WORLD_BANK_MAX_OFFSET,
    ),
    pagesDone: row.pagesDone,
    pagesFailed: row.pagesFailed,
    created: row.createdCount,
    updated: row.updatedCount,
    unchanged: row.unchangedCount,
    lastError: row.lastError,
    startedAt: row.startedAt?.toISOString() ?? null,
    finishedAt: row.completedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}
