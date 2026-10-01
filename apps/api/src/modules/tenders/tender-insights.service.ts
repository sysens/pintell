import { Inject, Injectable } from '@nestjs/common';
import {
  SYNCED_SOURCES,
  type SyncedSource,
  type TenderFacets,
  type TenderFacetsQuery,
  tenderFacetsSchema,
  type TenderStats,
  tenderStatsSchema,
} from '@pintell/contracts';

import { CACHE_TAGS } from '../../infrastructure/cache/cache-keys.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { cacheKeyOf, isoDateOrNull } from '../catalog/wire.js';
import { TenderFacetsRepository } from './tender-facets.repository.js';
import { toTenderFacets } from './tender-facets.mapper.js';
import { countryGroupDefinitions, focusRegion, resolveTenderFilters } from './tender-filters.js';
import {
  type ArchiveAggregate,
  type SourceAggregate,
  TenderStatsRepository,
} from './tender-stats.repository.js';

/** Facets: a GROUP BY per filter over the filtered set, so each combination is kept 5 minutes. */
const FACETS_TTL_SECONDS = 300;
/**
 * Stats load beside every list page and each figure aggregates the whole
 * archive: one scan per minute instead of one per visitor (legacy D-stats).
 */
const STATS_TTL_SECONDS = 60;
const TAGS = [CACHE_TAGS.tenders] as const;

function earliest(values: readonly (string | null)[]): string | null {
  return values.reduce<string | null>(
    (best, value) => (value !== null && (best === null || value < best) ? value : best),
    null,
  );
}

function latest<Value extends string | Date>(values: readonly (Value | null)[]): Value | null {
  return values.reduce<Value | null>(
    (best, value) => (value !== null && (best === null || value > best) ? value : best),
    null,
  );
}

function archiveOf(aggregate: ArchiveAggregate, noticesStored: number): TenderStats['archive'] {
  const total = aggregate.partitionsTotal;
  const done = aggregate.partitionsCompleted;
  return {
    // The worker's backfill switch is not visible to the API; an archive that
    // was ever planned has partitions, which is what the page needs to know.
    enabled: total > 0,
    partitionsTotal: total,
    partitionsCompleted: done,
    partitionsPending: total - done,
    percent: total === 0 ? 0 : Math.round((done / total) * 1000) / 10,
    rowsWalked: Math.round(aggregate.rowsWalked),
    rowsReachableKnown: Math.round(aggregate.rowsReachableKnown),
    noticesStored,
    upstreamTotal: aggregate.upstreamTotal,
    complete: total > 0 && done === total,
  };
}

/** `GET /v1/tenders/facets` and `GET /v1/tenders/stats`: shared aggregates, cached, tag `tenders`. */
@Injectable()
export class TenderInsightsService {
  constructor(
    private readonly facetsRepository: TenderFacetsRepository,
    private readonly statsRepository: TenderStatsRepository,
    @Inject(CacheService) private readonly cache: Pick<CacheService, 'getOrLoad'>,
  ) {}

  facets(query: TenderFacetsQuery): Promise<TenderFacets> {
    return this.cache.getOrLoad(
      {
        namespace: 'tenders:facets',
        key: cacheKeyOf(query),
        ttlSeconds: FACETS_TTL_SECONDS,
        tags: TAGS,
        schema: tenderFacetsSchema,
      },
      async () => {
        const groups = countryGroupDefinitions();
        const rows = await this.facetsRepository.facets(
          resolveTenderFilters(query),
          new Date(),
          groups,
        );
        return toTenderFacets(rows, groups);
      },
    );
  }

  stats(): Promise<TenderStats> {
    return this.cache.getOrLoad(
      {
        namespace: 'tenders:stats',
        key: 'all',
        ttlSeconds: STATS_TTL_SECONDS,
        tags: TAGS,
        schema: tenderStatsSchema,
      },
      () => this.loadStats(new Date()),
    );
  }

  private async loadStats(now: Date): Promise<TenderStats> {
    const [sources, countries, runs, completed, archive, focus] = await Promise.all([
      this.statsRepository.bySource(now),
      this.statsRepository.countries(),
      this.statsRepository.latestRuns(),
      this.statsRepository.lastCompletedRuns(),
      this.statsRepository.archive(),
      this.statsRepository.focus(now, focusRegion()),
    ]);
    const bySource = new Map<string, SourceAggregate>(sources.map((row) => [row.source, row]));
    const runBySource = new Map(runs.map((run) => [run.source, run.status]));
    // A walk that found nothing new still synchronised the source, so the last
    // completed run speaks for freshness; a notice write is the fallback for
    // sources with no recorded run.
    const completedBySource = new Map(completed.map((run) => [run.source, run.finishedAt]));
    const syncedAt = (source: SyncedSource): Date | null =>
      latest([completedBySource.get(source) ?? null, bySource.get(source)?.lastSyncedAt ?? null]);
    const sum = (pick: (row: SourceAggregate) => number): number =>
      sources.reduce((total, row) => total + pick(row), 0);
    const totalNotices = sum((row) => row.total);
    const lastSyncedAt = latest(SYNCED_SOURCES.map(syncedAt));
    return {
      totalNotices,
      openNotices: sum((row) => row.open),
      closingToday: sum((row) => row.closingToday),
      countries,
      earliestPublishedOn: isoDateOrNull(earliest(sources.map((row) => row.earliestPublishedOn))),
      latestPublishedOn: isoDateOrNull(latest(sources.map((row) => row.latestPublishedOn))),
      lastSyncedAt: lastSyncedAt?.toISOString() ?? null,
      // Every bank synced, at zero when it holds nothing yet; hand-entered
      // notices of funders we do not sync count in the totals only.
      sources: SYNCED_SOURCES.map((source) => {
        const row = bySource.get(source);
        return {
          source,
          notices: row?.total ?? 0,
          openNotices: row?.open ?? 0,
          lastSyncedAt: syncedAt(source)?.toISOString() ?? null,
          lastRunStatus: runBySource.get(source) ?? null,
        };
      }),
      archive: archiveOf(archive, totalNotices),
      focus,
    };
  }
}
