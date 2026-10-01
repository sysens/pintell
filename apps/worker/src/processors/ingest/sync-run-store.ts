import type { JsonObject, NoticeSource, SyncRunStatus } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { syncRuns } from '@pintell/db/schema';
import type { SyncRunStats } from '@pintell/sources';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { Clock } from '../../infra/clock.js';
import { DATABASE } from '../../infra/tokens.js';

/** The audit trail of sync runs (L-08): one row per run, per source. */
export abstract class SyncRunStore {
  abstract start(source: NoticeSource, trigger: string, details: JsonObject): Promise<string>;
  abstract finish(
    runId: string,
    stats: SyncRunStats,
    status: Exclude<SyncRunStatus, 'running'>,
  ): Promise<void>;
}

/** Errors on the row itself: enough to diagnose from the console list, bounded like legacy's 20. */
const ERROR_LINES = 20;

/** The counters that have no column of their own, kept in `details`. */
export function runDetails(stats: SyncRunStats): JsonObject {
  return {
    pagesRequested: stats.pagesRequested,
    detailsFetched: stats.detailsFetched,
    detailsFailed: stats.detailsFailed,
    detailsRefreshed: stats.detailsRefreshed,
    skipped: stats.skipped,
    countriesMapped: stats.countriesMapped,
    countriesCorrected: stats.countriesCorrected,
    countryFilterFailed: stats.countryFilterFailed,
    sectorsMapped: stats.sectorsMapped,
    sectorFilterFailed: stats.sectorFilterFailed,
    filesCaptured: stats.filesCaptured,
    filesUnchanged: stats.filesUnchanged,
    filesFailed: stats.filesFailed,
    projectsMirrored: stats.projectsMirrored,
    scopeWidened: stats.scopeWidened,
    aborted: stats.aborted,
    errorCount: stats.errorCount,
    errors: [...stats.errors],
    notes: [...stats.notes],
  };
}

@Injectable()
export class DrizzleSyncRunStore extends SyncRunStore {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
  ) {
    super();
  }

  async start(source: NoticeSource, trigger: string, details: JsonObject): Promise<string> {
    const [row] = await this.db
      .insert(syncRuns)
      .values({ source, trigger, status: 'running', startedAt: this.clock.now(), details })
      .returning({ id: syncRuns.id });
    if (row === undefined) {
      throw new Error('sync_runs insert returned no row');
    }
    return row.id;
  }

  async finish(
    runId: string,
    stats: SyncRunStats,
    status: Exclude<SyncRunStatus, 'running'>,
  ): Promise<void> {
    const [current] = await this.db
      .select({ details: syncRuns.details })
      .from(syncRuns)
      .where(eq(syncRuns.id, runId));
    await this.db
      .update(syncRuns)
      .set({
        status,
        finishedAt: this.clock.now(),
        pagesFetched: stats.pagesFetched,
        pagesFailed: stats.pagesFailed,
        noticesSeen: stats.noticesSeen,
        createdCount: stats.created,
        updatedCount: stats.updated,
        unchangedCount: stats.unchanged,
        // Rows upstream sent that could not be used, and detail pages that failed.
        failedCount: stats.skipped + stats.detailsFailed,
        outOfScopeCount: stats.outOfScope,
        upstreamTotal: stats.upstreamTotal,
        error: stats.errors.length === 0 ? null : stats.errors.slice(0, ERROR_LINES).join('\n'),
        details: { ...(current?.details ?? {}), ...runDetails(stats) },
      })
      .where(eq(syncRuns.id, runId));
  }
}
