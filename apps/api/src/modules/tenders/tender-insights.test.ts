import { tenderStatsSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { PassthroughCache, STUB_DATABASE } from '../member/testing/stubs.js';
import { TenderFacetsRepository } from './tender-facets.repository.js';
import { TenderInsightsService } from './tender-insights.service.js';
import {
  type ArchiveAggregate,
  type CompletedRun,
  type FocusAggregate,
  type LatestRun,
  type SourceAggregate,
  TenderStatsRepository,
} from './tender-stats.repository.js';

class FakeStats extends TenderStatsRepository {
  readonly regions: (readonly string[])[] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override bySource(): Promise<SourceAggregate[]> {
    return Promise.resolve([
      {
        source: 'worldbank',
        total: 900,
        open: 120,
        closingToday: 3,
        earliestPublishedOn: '2019-01-04',
        latestPublishedOn: '2026-09-23',
        lastSyncedAt: new Date('2026-09-24T06:00:00Z'),
      },
      {
        source: 'adb',
        total: 100,
        open: 30,
        closingToday: 1,
        earliestPublishedOn: '2021-05-01',
        latestPublishedOn: '2026-09-24',
        lastSyncedAt: new Date('2026-09-24T07:00:00Z'),
      },
    ]);
  }

  override countries(): Promise<number> {
    return Promise.resolve(84);
  }

  override latestRuns(): Promise<LatestRun[]> {
    return Promise.resolve([{ source: 'worldbank', status: 'success' }]);
  }

  /** The World Bank walk ended after its last notice write: it found nothing new. */
  override lastCompletedRuns(): Promise<CompletedRun[]> {
    return Promise.resolve([{ source: 'worldbank', finishedAt: new Date('2026-09-24T08:05:00Z') }]);
  }

  override archive(): Promise<ArchiveAggregate> {
    return Promise.resolve({
      partitionsTotal: 8,
      partitionsCompleted: 3,
      rowsWalked: 30_000,
      rowsReachableKnown: 80_000,
      upstreamTotal: 250_000,
    });
  }

  override focus(_now: Date, region: readonly string[]): Promise<FocusAggregate> {
    this.regions.push(region);
    return Promise.resolve({ total: 40, closingToday: 2, categorised: 36, countries: 7 });
  }
}

function service(stats: FakeStats): TenderInsightsService {
  return new TenderInsightsService(
    new TenderFacetsRepository(STUB_DATABASE),
    stats,
    new PassthroughCache(),
  );
}

describe('TenderInsightsService.stats', () => {
  it('reports the focus feed beside the archive figures', async () => {
    const stats = new FakeStats();
    const result = await service(stats).stats();
    expect(tenderStatsSchema.parse(result)).toEqual(result);
    expect(result.focus).toEqual({ total: 40, closingToday: 2, categorised: 36, countries: 7 });
    expect(stats.regions[0]).toContain('Uzbekistan');
    expect(result).toMatchObject({
      totalNotices: 1000,
      openNotices: 150,
      countries: 84,
      earliestPublishedOn: '2019-01-04',
      latestPublishedOn: '2026-09-24',
    });
  });

  it('dates freshness by the last completed walk, even one that changed nothing', async () => {
    const result = await service(new FakeStats()).stats();
    const synced = (source: string) =>
      result.sources.find((entry) => entry.source === source)?.lastSyncedAt;
    expect(synced('worldbank')).toBe('2026-09-24T08:05:00.000Z');
    // No recorded run: the latest notice write stands in.
    expect(synced('adb')).toBe('2026-09-24T07:00:00.000Z');
    expect(synced('ebrd')).toBeNull();
    expect(result.lastSyncedAt).toBe('2026-09-24T08:05:00.000Z');
  });

  it('says how far the archive walk has got in partitions and rows', async () => {
    const { archive } = await service(new FakeStats()).stats();
    expect(archive).toMatchObject({
      enabled: true,
      partitionsCompleted: 3,
      partitionsTotal: 8,
      partitionsPending: 5,
      percent: 37.5,
      noticesStored: 1000,
      upstreamTotal: 250_000,
      complete: false,
    });
  });
});
