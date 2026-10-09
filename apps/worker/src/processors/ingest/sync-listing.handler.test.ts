import { listingHash, type StoredListingState, UpstreamHttpError } from '@pintell/sources';
import { type EbrdRow, ebrdListingValues, ebrdNoticeId } from '@pintell/sources/ebrd';
import { describe, expect, it } from 'vitest';

import {
  FixedClock,
  MemoryLeaseStore,
  RecordingCacheTags,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import {
  fakeUpstreams,
  MemoryNoticeStore,
  MemorySyncRunStore,
  recordingFollowUps,
} from '../../testing/fakes-ingest.js';
import { listingDoubles } from '../../testing/fakes-listing.js';
import { NoticeWriter } from './notice-writer.js';
import { SyncListingHandlers } from './sync-listing.handler.js';

const NOW = new Date('2026-09-24T08:00:00.000Z');

const ROW: EbrdRow = {
  displayId: '51234',
  title: 'Design consultant',
  noticeType: 'Invitation for Tenders',
  exerciseTitle: 'Tashkent water',
  published: '20 Sep 2026',
  publishedSort: '2026-09-20',
  closing: '30 Oct 2026',
  closingSort: '2026-10-30',
  state: 'Open',
};

/** The mirror already holds the row, unchanged and read an hour ago. */
class ReadRecently extends MemoryNoticeStore {
  override listingState(): Promise<ReadonlyMap<string, StoredListingState>> {
    return Promise.resolve(
      new Map([
        [
          ebrdNoticeId(ROW.displayId),
          {
            listingHash: listingHash(ebrdListingValues(ROW)),
            detailFetchedAt: new Date(NOW.getTime() - 3_600_000),
            country: 'Uzbekistan',
            countries: ['Uzbekistan'],
            sectorLabels: [],
          },
        ],
      ]),
    );
  }
}

function setup() {
  const detailsRead: string[] = [];
  const store = new ReadRecently();
  const runs = new MemorySyncRunStore();
  const clock = new FixedClock(NOW);
  const { extras, captured } = listingDoubles(clock);
  const handler = new SyncListingHandlers(
    fakeUpstreams({
      ebrd: {
        fetchListing: () => Promise.resolve([ROW]),
        fetchDetail: (displayId) => {
          detailsRead.push(displayId);
          return Promise.reject(
            new UpstreamHttpError('ebrd', `https://ebrd.test/${displayId}`, 503),
          );
        },
        noticeUrl: (id) => `https://ebrd.test/${id}`,
      },
    }),
    store,
    new NoticeWriter(store, clock),
    runs,
    recordingFollowUps().dispatcher,
    extras,
    captured,
    new RecordingCacheTags(),
    clock,
    testSettings(),
    new MemoryLeaseStore(),
  );
  return { handler, detailsRead, runs };
}

describe('SyncListingHandlers', () => {
  it('leaves an unchanged, recently read profile alone on a routine walk', async () => {
    const { handler, detailsRead } = setup();
    const result = await handler.ebrd(
      { trigger: 'schedule', refreshProfiles: false },
      testContext(),
    );
    expect(detailsRead).toEqual([]);
    expect(result).toMatchObject({ unchanged: 1, detailsRefreshed: 0 });
  });

  it('re-reads every open profile when an operator forces a refresh', async () => {
    const { handler, detailsRead, runs } = setup();
    const result = await handler.ebrd(
      { trigger: 'operator', refreshProfiles: true },
      testContext({ name: 'sync-ebrd' }),
    );
    expect(detailsRead).toEqual(['51234']);
    expect(result).toMatchObject({ detailsRefreshed: 1 });
    expect(runs.started[0]).toMatchObject({
      source: 'ebrd',
      trigger: 'operator',
      details: { refreshProfiles: true },
    });
  });
});
