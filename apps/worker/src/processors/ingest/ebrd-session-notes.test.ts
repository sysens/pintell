import { UpstreamHttpError } from '@pintell/sources';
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
import { SessionNotes } from './upstreams.js';

const NOW = new Date('2026-09-29T08:00:00.000Z');
const RENEWED =
  'ECEPP listing: signed in again and resumed after the portal answered with signed-out page ' +
  '"Search Opportunities | ECEPP" at https://ecepp.ebrd.com/delta/noticeSearchResults.html (HTTP 200)';

function setup(fetchListing: () => Promise<never[]>, notes: SessionNotes) {
  const store = new MemoryNoticeStore();
  const runs = new MemorySyncRunStore();
  const clock = new FixedClock(NOW);
  const { extras, captured } = listingDoubles(clock);
  const handler = new SyncListingHandlers(
    fakeUpstreams({
      ebrd: {
        fetchListing,
        fetchDetail: () => Promise.reject(new Error('not asked')),
        noticeUrl: (id) => `https://ebrd.test/${id}`,
      },
      ebrdSessionNotes: notes,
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
  return { handler, runs };
}

describe('ECEPP session notes on the EBRD run', () => {
  it('records what the session went through during the run, and nothing from before it', async () => {
    const notes = new SessionNotes();
    notes.add('left over from an earlier job');
    const { handler, runs } = setup(() => {
      notes.add(RENEWED);
      return Promise.resolve([]);
    }, notes);
    await handler.ebrd({ trigger: 'schedule', refreshProfiles: false }, testContext());
    expect(runs.finished[0]?.notes).toEqual([RENEWED]);
  });

  it('keeps the notes when the listing fails, so the run shows why', async () => {
    const notes = new SessionNotes();
    const { handler, runs } = setup(() => {
      notes.add(RENEWED);
      return Promise.reject(new UpstreamHttpError('ebrd', 'https://ebrd.test/list', 503));
    }, notes);
    await handler
      .ebrd({ trigger: 'schedule', refreshProfiles: false }, testContext())
      .catch(() => undefined);
    expect(runs.finished[0]).toMatchObject({ status: 'failed', notes: [RENEWED] });
  });
});
