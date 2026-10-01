import type { ArchiveProgress, PartitionStatus } from '@pintell/contracts';

/**
 * Archive-walk arithmetic, ported from `@pintell/sources/worldbank`
 * (`summariseBackfill`, `reachableTotal`, `isPartitionDone`): the API does not
 * depend on the upstream adapters (docs/ARCHITECTURE.md), and these are pure
 * functions over stored partition rows. Keep them in step with the source.
 */

/** Upstream refuses offsets past this; a partition reaches at most this many rows. */
export const WORLD_BANK_MAX_OFFSET = 100_000;
/** The unfiltered walk over the newest notices; its total is the whole archive's. */
export const RECENT_PARTITION_KEY = 'recent';

export interface PartitionProgressRow {
  readonly key: string;
  readonly status: PartitionStatus;
  readonly nextOffset: number;
  readonly upstreamTotal: number | null;
}

export function isPartitionDone(status: PartitionStatus): boolean {
  return status === 'completed' || status === 'subdivided';
}

/** Rows a partition can actually reach, given the offset cap. */
export function reachableTotal(upstreamTotal: number | null, maxOffset: number): number | null {
  return upstreamTotal === null ? null : Math.min(upstreamTotal, maxOffset);
}

/** 0–100 for one partition: done is 100, unknown size is 0, otherwise offset over reach. */
export function partitionProgressPercent(row: PartitionProgressRow, maxOffset: number): number {
  if (isPartitionDone(row.status)) {
    return 100;
  }
  const reachable = reachableTotal(row.upstreamTotal, maxOffset);
  if (reachable === null || reachable === 0) {
    return 0;
  }
  const percent = (Math.min(row.nextOffset, reachable) / reachable) * 100;
  return Math.round(percent * 10) / 10;
}

export interface BackfillSummary {
  readonly partitionsTotal: number;
  readonly partitionsCompleted: number;
  readonly partitionsPending: number;
  readonly percent: number;
  readonly rowsWalked: number;
  readonly rowsReachableKnown: number;
  readonly upstreamTotal: number | null;
  readonly complete: boolean;
}

/**
 * Coverage measured in partitions rather than rows: a partition's row count is
 * unknown until its first page, so a row-based percentage would read 100%
 * while most partitions had not started.
 */
export function summariseBackfill(
  partitions: readonly PartitionProgressRow[],
  maxOffset: number = WORLD_BANK_MAX_OFFSET,
): BackfillSummary {
  const done = partitions.filter((partition) => isPartitionDone(partition.status)).length;
  let rowsWalked = 0;
  let rowsReachableKnown = 0;
  for (const partition of partitions) {
    const reachable = reachableTotal(partition.upstreamTotal, maxOffset);
    rowsWalked += Math.min(partition.nextOffset, reachable ?? partition.nextOffset);
    rowsReachableKnown += reachable ?? 0;
  }
  const total = partitions.length;
  return {
    partitionsTotal: total,
    partitionsCompleted: done,
    partitionsPending: total - done,
    percent: total === 0 ? 0 : Math.round((done / total) * 1000) / 10,
    rowsWalked,
    rowsReachableKnown,
    upstreamTotal:
      partitions.find((partition) => partition.key === RECENT_PARTITION_KEY)?.upstreamTotal ?? null,
    complete: total > 0 && done === total,
  };
}

/** The contract's archive block: the walk's summary plus what is stored. */
export function archiveProgress(
  partitions: readonly PartitionProgressRow[],
  options: { readonly enabled: boolean; readonly noticesStored: number },
): ArchiveProgress {
  const summary = summariseBackfill(partitions);
  return { enabled: options.enabled, noticesStored: options.noticesStored, ...summary };
}
