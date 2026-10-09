import {
  ensureError,
  type JsonObject,
  type NoticeSource,
  type SyncRunStatus,
} from '@pintell/contracts';
import { recordRunError, resolveRunStatus, type SyncRunStats } from '@pintell/sources';
import type { Logger } from '@pintell/server-kit';

import { type LeaseStore, withLease } from '../../infra/lease.js';
import type { NoticeWriteResult } from './notice-writer.js';
import type { SyncRunStore } from './sync-run-store.js';

/**
 * The run read nothing at all (the listing or every page failed). Thrown after
 * the run is recorded, so BullMQ retries it on the ingest backoff — the legacy
 * tasks retried exactly this case and absorbed every partial failure.
 */
export class UpstreamUnavailableError extends Error {
  override readonly name = 'UpstreamUnavailableError';
}

export interface SyncSessionOptions {
  readonly runs: SyncRunStore;
  readonly source: NoticeSource;
  readonly trigger: string;
  readonly stats: SyncRunStats;
  readonly details: JsonObject;
  readonly log: Logger;
}

export interface SyncSessionOutcome {
  readonly runId: string;
  readonly status: Exclude<SyncRunStatus, 'running'>;
  readonly results: readonly NoticeWriteResult[];
  /** What `handOn` reported (the follow-ups it queued). */
  readonly handedOn: JsonObject;
}

/** What a walk wrote, handed on (cache, follow-ups); reports what it queued. */
export type HandOn = (committed: readonly NoticeWriteResult[]) => Promise<JsonObject>;

/** Hands on what a failed walk committed; a failure here must not hide the walk's own error. */
async function handOnAfterFailure(
  options: SyncSessionOptions,
  handOn: HandOn,
  committed: readonly NoticeWriteResult[],
): Promise<void> {
  try {
    const handedOn = await handOn(committed);
    options.log.info({ handedOn, batches: committed.length }, 'follow-ups of a failed sync queued');
  } catch (caught) {
    options.log.error({ err: ensureError(caught) }, 'follow-ups of a failed sync not queued');
  }
}

/**
 * Runs a walk inside a recorded `sync_runs` row. The row is finished whatever
 * happens: an unexpected error marks the run aborted (and is rethrown), so the
 * audit trail never shows a run stuck in `running` for a job that died.
 *
 * The walk pushes each batch's result into `committed` as soon as the batch
 * is written, and `handOn` gets them all — after a walk that finished, and
 * equally after one that failed partway: the batches written before the
 * failure are in the mirror, and the retry would find their hashes unchanged
 * and plan nothing, so their extraction, indexing and digests would be lost.
 */
export async function runRecordedSync(
  options: SyncSessionOptions,
  walk: (committed: NoticeWriteResult[]) => Promise<void>,
  handOn: HandOn,
): Promise<SyncSessionOutcome> {
  const { stats } = options;
  const runId = await options.runs.start(options.source, options.trigger, options.details);
  const committed: NoticeWriteResult[] = [];
  try {
    await walk(committed);
  } catch (caught) {
    const error = ensureError(caught);
    stats.aborted = true;
    recordRunError(stats, `fatal: ${error.message}`);
    await options.runs.finish(runId, stats, 'failed');
    await handOnAfterFailure(options, handOn, committed);
    throw error;
  }
  const status = resolveRunStatus(stats);
  await options.runs.finish(runId, stats, status);
  options.log.info(
    {
      runId,
      status,
      created: stats.created,
      updated: stats.updated,
      unchanged: stats.unchanged,
      outOfScope: stats.outOfScope,
      pagesFetched: stats.pagesFetched,
      pagesFailed: stats.pagesFailed,
      errors: stats.errorCount,
    },
    'sync finished',
  );
  if (status === 'failed') {
    await handOnAfterFailure(options, handOn, committed);
    throw new UpstreamUnavailableError(
      `${options.source} sync read nothing: ${stats.errors[0] ?? 'no page could be fetched'}`,
    );
  }
  return { runId, status, results: committed, handedOn: await handOn(committed) };
}

/** One walk per source at a time, across replicas; renewed while it walks. */
export const SYNC_LEASE_TTL_MS = 2 * 60_000;

export function syncLease(source: NoticeSource): { key: string; ttlMs: number } {
  return { key: `ingest:sync:${source}`, ttlMs: SYNC_LEASE_TTL_MS };
}

/**
 * Runs a source's sync under its lease. With several worker-core replicas a
 * scheduled walk and an operator's or the startup's walk of the same bank
 * would otherwise run at once, reading every page twice from an upstream
 * that rate-limits us; the second is skipped, as a second backfill slice is.
 */
export async function exclusiveSync(
  leases: LeaseStore,
  source: NoticeSource,
  log: Logger,
  sync: () => Promise<JsonObject>,
): Promise<JsonObject> {
  const outcome = await withLease(leases, syncLease(source), log, sync);
  if (!outcome.held) {
    log.info({ source }, 'another sync of this source is walking; skipped');
    return { skipped: 'sync_in_progress', source };
  }
  return outcome.value;
}

/** The job result for a recorded sync: counts, never notice data. */
export function syncSummary(outcome: SyncSessionOutcome, stats: SyncRunStats): JsonObject {
  return {
    runId: outcome.runId,
    status: outcome.status,
    created: stats.created,
    updated: stats.updated,
    unchanged: stats.unchanged,
    outOfScope: stats.outOfScope,
    pagesFetched: stats.pagesFetched,
    pagesFailed: stats.pagesFailed,
    errors: stats.errorCount,
  };
}

/** Whether any row changed, i.e. whether the API's cached tender lists are stale. */
export function changedAnything(results: readonly NoticeWriteResult[]): boolean {
  return results.some((result) => result.created.length > 0 || result.updated.length > 0);
}
