import { type PartitionStatus, ensureError } from '@pintell/contracts';

import { expectUpstreamFailure } from '../errors.js';
import { type Sleep, realSleep } from '../http/timing.js';
import { type SyncRunStats, recordRunError } from '../sync/run-stats.js';
import type { ScopeFilter } from '../sync/scope.js';
import type { SourceNotice } from '../types.js';
import {
  type PartitionSpec,
  type PartitionState,
  RECENT_PARTITION_KEY,
  isPartitionDone,
  reachableTotal,
  subdivisionPartitions,
} from './backfill-planner.js';
import type { WorldBankMapOptions } from './notice-mapper.js';
import type { NoticePage, WorldBankNoticesClient } from './notices-client.js';
import { mapNoticePage } from './sync.js';

export interface BackfillSliceOptions {
  readonly client: Pick<WorldBankNoticesClient, 'fetchPage'>;
  readonly partition: PartitionSpec & Pick<PartitionState, 'nextOffset' | 'upstreamTotal'>;
  readonly maxPages: number;
  readonly rowsPerPage: number;
  readonly maxOffset: number;
  /** Pause between pages: the walk issues thousands of requests to a public service. */
  readonly pageDelayMs: number;
  readonly stats: SyncRunStats;
  readonly scope: ScopeFilter;
  readonly mapOptions: WorldBankMapOptions;
  /** Writes one page; awaited before the checkpoint moves past it. */
  readonly onPage: (notices: readonly SourceNotice[]) => Promise<void>;
  /** Renews the slice lease (`BACKFILL_LEASE`) — proof the slice is alive. Called after every page. */
  readonly renewLease: () => Promise<void>;
  readonly sleep?: Sleep;
  readonly signal?: AbortSignal;
}

/** The partition row after the slice, as data for the worker to persist. */
export interface BackfillSliceOutcome {
  readonly partitionKey: string;
  readonly pagesDone: number;
  readonly pagesFailed: number;
  readonly nextOffset: number;
  readonly upstreamTotal: number | null;
  readonly status: PartitionStatus;
  /** True when this slice walked the partition to its end (completed or subdivided). */
  readonly finishedPartition: boolean;
  readonly lastError: string | null;
  /** Partitions to create because this one passed the offset cap. */
  readonly children: readonly PartitionSpec[];
}

/**
 * Walks a bounded number of pages of one partition from its checkpoint.
 *
 * A failed page ends the slice with the checkpoint left on it, so the next
 * slice retries exactly that page; a partition whose first page fails goes
 * back to `pending`. The walk is complete at an empty page, at upstream's
 * total, or at the offset cap — and a country whose total exceeds the cap is
 * `subdivided` into per-method children rather than silently truncated.
 * Every notice is upserted by id, so overlap with the incremental sync and
 * between partitions is harmless.
 */
export async function runBackfillSlice(
  options: BackfillSliceOptions,
): Promise<BackfillSliceOutcome> {
  const { partition, stats } = options;
  const sleep = options.sleep ?? realSleep;
  stats.pagesRequested += options.maxPages;
  let offset = partition.nextOffset;
  let upstreamTotal = partition.upstreamTotal;
  let pagesDone = 0;
  let pagesFailed = 0;
  let lastError: string | null = null;
  let completed = false;

  for (let index = 0; index < options.maxPages; index += 1) {
    if (offset >= options.maxOffset) {
      completed = true;
      break;
    }
    let page: NoticePage;
    try {
      page = await options.client.fetchPage({
        offset,
        rows: options.rowsPerPage,
        filters: partition.filters,
        signal: options.signal,
      });
    } catch (caught) {
      const failure = expectUpstreamFailure(ensureError(caught));
      pagesFailed += 1;
      stats.pagesFailed += 1;
      lastError = failure.message.slice(0, 2000);
      recordRunError(stats, `${partition.key} offset=${offset}: ${failure.message}`);
      break;
    }
    stats.pagesFetched += 1;
    if (page.total !== null) {
      upstreamTotal = page.total;
      stats.upstreamTotal = page.total;
    }
    if (page.records.length === 0 && page.rejected.length === 0) {
      completed = true;
      break;
    }
    await options.onPage(
      mapNoticePage(page, partition.key, options.scope, options.mapOptions, stats),
    );
    offset += options.rowsPerPage;
    pagesDone += 1;
    await options.renewLease();
    if (page.total !== null && offset >= page.total) {
      completed = true;
      break;
    }
    if (index < options.maxPages - 1) {
      await sleep(options.pageDelayMs, options.signal);
    }
  }

  const children =
    completed && upstreamTotal !== null && upstreamTotal > options.maxOffset
      ? subdivisionPartitions(partition)
      : [];
  let status: PartitionStatus = 'running';
  if (completed) {
    status = children.length > 0 ? 'subdivided' : 'completed';
  } else if (pagesDone === 0 && pagesFailed > 0) {
    status = 'pending';
  }
  return {
    partitionKey: partition.key,
    pagesDone,
    pagesFailed,
    nextOffset: offset,
    upstreamTotal,
    status,
    finishedPartition: completed,
    lastError,
    children,
  };
}

export interface BackfillProgress {
  readonly partitionsTotal: number;
  readonly partitionsCompleted: number;
  readonly partitionsPending: number;
  /** Share of partitions finished, one decimal. */
  readonly percent: number;
  readonly rowsWalked: number;
  /** Sum of reachable totals over partitions that have reported one. */
  readonly rowsReachableKnown: number;
  /** What upstream says the whole archive holds (the unfiltered walk's total). */
  readonly upstreamTotal: number | null;
  readonly complete: boolean;
}

/**
 * Coverage of the archive walk, measured in partitions rather than rows: a
 * partition's row count is unknown until its first page, so a row-based
 * percentage would read 100% while most partitions had not even started.
 */
export function summariseBackfill(
  partitions: readonly Pick<PartitionState, 'key' | 'status' | 'nextOffset' | 'upstreamTotal'>[],
  maxOffset: number,
): BackfillProgress {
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
