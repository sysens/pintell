import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { UpstreamHttpError, UpstreamParseError } from '../errors.js';
import { parseHtml } from '../html/dom.js';
import { createRunStats, resolveRunStatus } from '../sync/run-stats.js';
import type { NoticeBatch, StoredListingState } from '../types.js';
import type { EbrdClient } from './client.js';
import { resolveEbrdConfig } from './config.js';
import { type EbrdDetail, parseEbrdDetail } from './detail-parser.js';
import { type EbrdRow, parseEbrdListing } from './listing-parser.js';
import { walkEbrdNotices } from './sync.js';

const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
const ROWS = parseEbrdListing(parseHtml(fixture('listing.html')));
const DETAIL = parseEbrdDetail(fixture('detail.html'));
const NOW = new Date('2026-09-24T12:00:00Z');

function fakeEbrd(rows: EbrdRow[] | Error, detail: EbrdDetail, failDetails: string[] = []) {
  const detailCalls: string[] = [];
  const client: Pick<EbrdClient, 'fetchListing' | 'fetchDetail' | 'noticeUrl'> = {
    fetchListing: () =>
      rows instanceof Error
        ? Promise.reject(new UpstreamHttpError('ebrd', 'https://ecepp.ebrd.com/', 503))
        : Promise.resolve(rows),
    fetchDetail: (displayId) => {
      detailCalls.push(displayId);
      return failDetails.includes(displayId)
        ? Promise.reject(new UpstreamParseError('ebrd', `notice ${displayId}`, 'scripted failure'))
        : Promise.resolve({ ...detail });
    },
    noticeUrl: (displayId) =>
      `https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId=${displayId}`,
  };
  return { client, detailCalls };
}

async function run(
  client: Pick<EbrdClient, 'fetchListing' | 'fetchDetail' | 'noticeUrl'>,
  stored: ReadonlyMap<string, StoredListingState> = new Map(),
  batchSize = 10,
) {
  const stats = createRunStats('ebrd');
  const batches: NoticeBatch[] = [];
  for await (const batch of walkEbrdNotices({
    client,
    config: { ...resolveEbrdConfig(), batchSize },
    stats,
    now: NOW,
    lookup: () => Promise.resolve(stored),
  })) {
    batches.push(batch);
  }
  return { stats, batches, notices: batches.flatMap((batch) => batch.notices) };
}

function storedFrom(
  notices: NoticeBatch['notices'],
  detailFetchedAt = NOW,
): Map<string, StoredListingState> {
  return new Map(
    notices.map((notice) => [
      notice.id,
      {
        listingHash: notice.listingHash ?? '',
        detailFetchedAt,
        country: notice.country,
        countries: notice.countries,
        sectorLabels: notice.opportunity.sectorLabels,
      },
    ]),
  );
}

describe('walkEbrdNotices', () => {
  it('mirrors open and preliminary notices only', async () => {
    const { client, detailCalls } = fakeEbrd(ROWS, DETAIL);
    const { stats, notices } = await run(client);

    // The Closed row is neither counted nor read.
    expect(stats.noticesSeen).toBe(2);
    expect(detailCalls).toEqual(['46391118', '46400002']);
    expect(notices.map((notice) => notice.id)).toEqual(['EBRD-46391118', 'EBRD-46400002']);
    expect(resolveRunStatus(stats)).toBe('success');
  });

  it('opens no notice page on a second identical run', async () => {
    const first = await run(fakeEbrd(ROWS, DETAIL).client);
    const { client, detailCalls } = fakeEbrd(ROWS, DETAIL);
    const { stats, batches } = await run(client, storedFrom(first.notices));

    expect(detailCalls).toEqual([]);
    expect(stats.unchanged).toBe(2);
    expect(batches.at(-1)?.unchangedIds).toEqual(['EBRD-46391118', 'EBRD-46400002']);
  });

  it('re-reads a notice whose stored copy went stale', async () => {
    const first = await run(fakeEbrd(ROWS, DETAIL).client);
    const { client, detailCalls } = fakeEbrd(ROWS, DETAIL);
    const { stats } = await run(
      client,
      storedFrom(first.notices, new Date('2026-09-01T00:00:00Z')),
    );

    expect(detailCalls).toHaveLength(2);
    expect(stats.detailsRefreshed).toBe(2);
  });

  it('records an unreadable listing as a failed run', async () => {
    const { stats, batches } = await run(fakeEbrd(new Error('down'), DETAIL).client);

    expect(batches).toEqual([]);
    expect(resolveRunStatus(stats)).toBe('failed');
    expect(stats.errors[0]).toContain('listing: ebrd:');
  });

  it('treats a failed notice page as partial, not fatal', async () => {
    const { stats, notices } = await run(fakeEbrd(ROWS, DETAIL, ['46391118']).client);

    expect(stats).toMatchObject({ detailsFailed: 1, detailsFetched: 1 });
    expect(notices.map((notice) => notice.id)).toEqual(['EBRD-46400002']);
    expect(resolveRunStatus(stats)).toBe('partial');
  });

  it('yields in batches so a killed run keeps what it already read', async () => {
    const { batches } = await run(fakeEbrd(ROWS, DETAIL).client, new Map(), 1);

    expect(batches.map((batch) => batch.notices.length)).toEqual([1, 1, 0]);
  });
});
