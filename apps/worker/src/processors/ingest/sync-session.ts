import {
  ensureError,
  type JsonObject,
  type NoticeSource,
  type SyncRunStatus,
} from '@pintell/contracts';
import { recordRunError, resolveRunStatus, type SyncRunStats } from '@pintell/sources';
import type { Logger } from '@pintell/server-kit';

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
}

/**
 * Runs a walk inside a recorded `sync_runs` row. The row is finished whatever
 * happens: an unexpected error marks the run aborted (and is rethrown), so the
 * audit trail never shows a run stuck in `running` for a job that died.
 */
export async function runRecordedSync(
  options: SyncSessionOptions,
  walk: () => Promise<readonly NoticeWriteResult[]>,
): Promise<SyncSessionOutcome> {
  const { stats } = options;
  const runId = await options.runs.start(options.source, options.trigger, options.details);
  let results: readonly NoticeWriteResult[];
  try {
    results = await walk();
  } catch (caught) {
    const error = ensureError(caught);
    stats.aborted = true;
    recordRunError(stats, `fatal: ${error.message}`);
    await options.runs.finish(runId, stats, 'failed');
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
    throw new UpstreamUnavailableError(
      `${options.source} sync read nothing: ${stats.errors[0] ?? 'no page could be fetched'}`,
    );
  }
  return { runId, status, results };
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
