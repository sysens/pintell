import { tenderListQuerySchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { NoticeCatalogRepository } from '../catalog/notice-catalog.repository.js';
import type { NoticeListRow } from '../catalog/notice-list.js';
import { PassthroughCache, STUB_DATABASE } from '../member/testing/stubs.js';
import { TenderListService } from './tender-list.service.js';

/** A catalog of `stored` notices whose planner estimate is `estimate`. */
class FakeCatalog extends NoticeCatalogRepository {
  counted = 0;

  constructor(
    private readonly stored: number,
    private readonly estimate: number | null,
  ) {
    super(STUB_DATABASE);
  }

  override listRows(): Promise<NoticeListRow[]> {
    return Promise.resolve([]);
  }

  override count(): Promise<number> {
    this.counted += 1;
    return Promise.resolve(this.stored);
  }

  override estimateTotal(): Promise<number | null> {
    return Promise.resolve(this.estimate);
  }
}

function listed(catalog: FakeCatalog, query: Record<string, string>) {
  const service = new TenderListService(catalog, new PassthroughCache());
  return service.list(tenderListQuerySchema.parse(query), new Date('2026-11-27T12:00:00.000Z'));
}

describe('TenderListService totals', () => {
  it('counts the unfiltered archive exactly while it is small, so it agrees with the stats', async () => {
    const catalog = new FakeCatalog(31_714, 30_968);
    const page = await listed(catalog, {});
    expect(page).toMatchObject({ total: 31_714, totalIsEstimate: false });
    expect(catalog.counted).toBe(1);
  });

  it('reads a large unfiltered archive from the planner estimate instead of scanning it', async () => {
    const catalog = new FakeCatalog(1_204_511, 1_200_000);
    const page = await listed(catalog, {});
    expect(page).toMatchObject({ total: 1_200_000, totalIsEstimate: true });
    expect(catalog.counted).toBe(0);
  });

  it('counts when the table has never been analysed', async () => {
    const page = await listed(new FakeCatalog(12, null), {});
    expect(page).toMatchObject({ total: 12, totalIsEstimate: false });
  });

  it('always counts a filtered list exactly', async () => {
    const catalog = new FakeCatalog(218, 1_200_000);
    const page = await listed(catalog, { source: 'adb', stage: 'open' });
    expect(page).toMatchObject({ total: 218, totalIsEstimate: false });
  });

  it('reports the real total on an empty page past the end', async () => {
    const page = await listed(new FakeCatalog(218, 1_200_000), { source: 'adb', page: '250' });
    expect(page).toMatchObject({ items: [], page: 250, total: 218 });
  });
});
