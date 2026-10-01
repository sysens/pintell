import { Inject, Injectable } from '@nestjs/common';
import {
  type ConsoleOverview,
  consoleOverviewSchema,
  SYNC_RUN_STATUSES,
  SYNCED_SOURCES,
  type SyncHealth,
} from '@pintell/contracts';
import { notices } from '@pintell/db/schema';

import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { archiveProgress } from '../shared/archive-progress.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../shared/console-settings.js';
import { type LatestRun, OverviewRepository, type SyncRunCount } from './overview.repository.js';

const TOP_N = 10;
const SYNC_WINDOW_HOURS = 24;
/** The dashboard is polled; thirty seconds of staleness is invisible to an operator. */
const OVERVIEW_TTL_SECONDS = 30;

export type OverviewCache = Pick<CacheService, 'getOrLoad'>;

/** Per-bank sync health over the window; every synced bank and status appears, zeros included. */
export function buildSyncHealth(
  counts: readonly SyncRunCount[],
  latest: readonly LatestRun[],
  latestSuccess: readonly LatestRun[],
  windowHours: number,
): SyncHealth[] {
  return SYNCED_SOURCES.map((source) => {
    const bySource = counts.filter((row) => row.source === source);
    const countOf = (status: string): number =>
      bySource.find((row) => row.status === status)?.count ?? 0;
    const last = latest.find((run) => run.source === source) ?? null;
    const success = latestSuccess.find((run) => run.source === source) ?? null;
    return {
      source,
      windowHours,
      runsInWindow: bySource.reduce((sum, row) => sum + row.count, 0),
      // A partial run fetched some pages and lost others: an operator wants both counted.
      failuresInWindow: countOf('failed') + countOf('partial'),
      byStatus: SYNC_RUN_STATUSES.map((status) => ({
        value: status,
        count: countOf(status),
        label: null,
      })),
      lastRunAt: last?.startedAt.toISOString() ?? null,
      lastRunStatus: last?.status ?? null,
      lastSuccessAt: success?.startedAt.toISOString() ?? null,
    };
  });
}

/**
 * How fresh the notices are. A sync that found nothing new still synchronised
 * its source, so the last completed run speaks for freshness; the last notice
 * write covers sources with no recorded run.
 */
export function syncFreshness(
  lastWriteAt: string | null,
  lastCompletedAt: string | null,
  now: Date,
  staleAfterMinutes: number,
): ConsoleOverview['freshness'] {
  const instants = [lastWriteAt, lastCompletedAt].filter((value) => value !== null);
  const lastSyncedAt =
    instants.length === 0
      ? null
      : instants.reduce((later, value) => (Date.parse(value) > Date.parse(later) ? value : later));
  const minutesSinceSync =
    lastSyncedAt === null
      ? null
      : Math.max(0, Math.floor((now.getTime() - Date.parse(lastSyncedAt)) / 60_000));
  return {
    lastSyncedAt,
    minutesSinceSync,
    stale: minutesSinceSync === null || minutesSinceSync > staleAfterMinutes,
  };
}

/** `GET /v1/console/overview` (L-44), cached 30 s in Redis under the `tenders` tag. */
@Injectable()
export class OverviewService {
  constructor(
    private readonly repository: OverviewRepository,
    @Inject(CacheService) private readonly cache: OverviewCache,
    @InjectConsoleSettings() private readonly settings: ConsoleSettings,
  ) {}

  overview(): Promise<ConsoleOverview> {
    return this.cache.getOrLoad(
      {
        namespace: 'console:overview',
        key: {},
        ttlSeconds: OVERVIEW_TTL_SECONDS,
        tags: ['tenders'],
        schema: consoleOverviewSchema,
      },
      () => this.load(new Date()),
    );
  }

  async load(now: Date): Promise<ConsoleOverview> {
    const since = new Date(now.getTime() - SYNC_WINDOW_HOURS * 3_600_000);
    const [totals, countries, perYear, topCountries, methods, types] = await Promise.all([
      this.repository.noticeTotals(now),
      this.repository.countryCount(),
      this.repository.perYear(),
      this.repository.topValues(notices.country, TOP_N),
      this.repository.topValues(
        notices.procurementMethodCode,
        TOP_N,
        notices.procurementMethodName,
      ),
      this.repository.topValues(notices.noticeType, TOP_N),
    ]);
    const [runCounts, latest, latestSuccess, partitions, organizations, lastCompleted] =
      await Promise.all([
        this.repository.syncRunCounts(since),
        this.repository.latestRuns(false),
        this.repository.latestRuns(true),
        this.repository.partitions(),
        this.repository.organizationCounts(),
        this.repository.lastCompletedSyncAt(),
      ]);
    return {
      generatedAt: now.toISOString(),
      notices: {
        total: totals.total,
        open: totals.open,
        closingWithin7Days: totals.closingWithin7Days,
        withoutPublishedDate: totals.withoutPublishedDate,
        earliestPublishedOn: totals.earliestPublishedOn,
        latestPublishedOn: totals.latestPublishedOn,
        countries,
      },
      freshness: syncFreshness(
        totals.lastSyncedAt,
        lastCompleted,
        now,
        this.settings.staleSyncMinutes,
      ),
      perYear,
      topCountries,
      procurementMethods: methods,
      noticeTypes: types,
      syncHealth: buildSyncHealth(runCounts, latest, latestSuccess, SYNC_WINDOW_HOURS),
      archive: archiveProgress(partitions, {
        enabled: this.settings.backfillEnabled,
        noticesStored: totals.total,
      }),
      organizations: {
        total: organizations.pending + organizations.confirmed + organizations.rejected,
        ...organizations,
      },
    };
  }
}
