import type { AiibFeedState, AiibListingResponse, AiibRow } from '@pintell/sources/aiib';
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
import { AiibFeedStateStore } from './aiib-feed-state.js';
import { NoticeWriter } from './notice-writer.js';
import { SyncAiibHandler } from './sync-aiib.handler.js';

const NOW = new Date('2026-09-28T20:00:00.000Z');
const ROW: AiibRow = {
  id: 'Sep 28, 2026',
  cd: 'Oct 5, 2026',
  mb: 'Uzbekistan',
  pj: 'Water Project',
  ds: 'Network works',
  cr: '',
  sd: '',
  pc: '',
  st: 'Water',
  ct: 'Notices',
  tp: 'Request for Bids',
  dc: '/en/file.pdf',
};

class MemoryAiibFeedStateStore extends AiibFeedStateStore {
  value: AiibFeedState = { etag: undefined, lastModified: undefined, rows: 0 };

  read(): Promise<AiibFeedState> {
    return Promise.resolve(this.value);
  }

  write(state: AiibFeedState): Promise<void> {
    this.value = state;
    return Promise.resolve();
  }
}

function setup(
  response: AiibListingResponse,
  state: AiibFeedState = { etag: undefined, lastModified: undefined, rows: 0 },
) {
  const store = new MemoryNoticeStore();
  const runs = new MemorySyncRunStore();
  const feedState = new MemoryAiibFeedStateStore();
  feedState.value = state;
  const cache = new RecordingCacheTags();
  const handler = new SyncAiibHandler(
    fakeUpstreams({ aiib: { fetchListing: () => Promise.resolve(response) } }),
    feedState,
    new NoticeWriter(store, new FixedClock(NOW)),
    runs,
    recordingFollowUps().dispatcher,
    cache,
    new FixedClock(NOW),
    testSettings(),
    new MemoryLeaseStore(),
  );
  return { handler, store, runs, feedState, cache };
}

describe('SyncAiibHandler', () => {
  it('writes changed static-register rows and records the returned ETag after the writes', async () => {
    const { handler, store, runs, feedState, cache } = setup({
      status: 'modified',
      etag: '"aiib-v1"',
      lastModified: 'Mon, 28 Sep 2026 12:00:00 GMT',
      rows: [ROW],
    });

    const result = await handler.handle(
      { trigger: 'schedule' },
      testContext({ name: 'sync-aiib' }),
    );

    expect(store.batches[0]?.inserts[0]).toMatchObject({ source: 'aiib', country: 'Uzbekistan' });
    expect(feedState.value).toEqual({
      etag: '"aiib-v1"',
      lastModified: 'Mon, 28 Sep 2026 12:00:00 GMT',
      rows: 1,
    });
    expect(cache.bumped).toEqual(['tenders']);
    expect(runs.started[0]).toMatchObject({ source: 'aiib', details: { revalidated: true } });
    expect(result).toMatchObject({ created: 1, revalidated: true });
  });

  it('uses a 304 response without writing rows or invalidating cached tenders', async () => {
    const { handler, store, feedState, cache } = setup(
      { status: 'not_modified', etag: null, lastModified: null },
      { etag: '"aiib-v1"', lastModified: 'Mon, 28 Sep 2026 12:00:00 GMT', rows: 26 },
    );

    const result = await handler.handle(
      { trigger: 'schedule' },
      testContext({ name: 'sync-aiib' }),
    );

    expect(store.batches).toEqual([]);
    expect(feedState.value).toEqual({
      etag: '"aiib-v1"',
      lastModified: 'Mon, 28 Sep 2026 12:00:00 GMT',
      rows: 26,
    });
    expect(cache.bumped).toEqual([]);
    expect(result).toMatchObject({ unchanged: 26, pagesFetched: 1, revalidated: true });
  });
});
