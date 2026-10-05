import type { StoredListingState } from '@pintell/sources';
import { describe, expect, it } from 'vitest';

import { FixedClock, sourceNotice, TEST_FEATURES } from '../../testing/fakes.js';
import { planFollowUps } from './follow-ups.js';
import type { StoredNoticeState } from './notice-row.js';
import { NoticeStore, type NoticeWriteBatch, readColumns } from './notice-store.js';
import { NoticeWriter } from './notice-writer.js';

class FakeNoticeStore extends NoticeStore {
  readonly batches: NoticeWriteBatch[] = [];

  constructor(private readonly stored: ReadonlyMap<string, StoredNoticeState> = new Map()) {
    super();
  }

  storedState(ids: readonly string[]): Promise<ReadonlyMap<string, StoredNoticeState>> {
    return Promise.resolve(new Map([...this.stored].filter(([id]) => ids.includes(id))));
  }

  listingState(): Promise<ReadonlyMap<string, StoredListingState>> {
    return Promise.resolve(new Map());
  }

  write(batch: NoticeWriteBatch): Promise<{ readonly inserted: readonly string[] }> {
    this.batches.push(batch);
    return Promise.resolve({ inserted: batch.inserts.map((row) => row.id) });
  }
}

const now = new Date('2026-09-24T08:00:00.000Z');

describe('NoticeWriter', () => {
  it('creates new notices, updates changed ones and leaves identical ones untouched', async () => {
    const store = new FakeNoticeStore(
      new Map([
        ['OP-SAME', { contentHash: 'same', categorySource: 'rules' }],
        ['OP-CHANGED', { contentHash: 'old', categorySource: 'manual' }],
      ]),
    );
    const writer = new NoticeWriter(store, new FixedClock(now));
    const result = await writer.write(
      [
        sourceNotice({ id: 'OP-NEW', contentHash: 'new' }),
        sourceNotice({ id: 'OP-SAME', contentHash: 'same' }),
        sourceNotice({ id: 'OP-CHANGED', contentHash: 'changed' }),
      ],
      { listingRead: false },
    );
    expect(result.plan.create.map((notice) => notice.id)).toEqual(['OP-NEW']);
    expect(result.plan.update.map((notice) => notice.id)).toEqual(['OP-CHANGED']);
    expect(result.plan.unchangedIds).toEqual(['OP-SAME']);
    const [batch] = store.batches;
    expect(batch?.inserts.map((row) => row.id)).toEqual(['OP-NEW']);
    expect(batch?.updates.map((update) => update.id)).toEqual(['OP-CHANGED']);
    // The manual label of the changed notice survives the content update.
    expect(batch?.updates[0]?.set).not.toHaveProperty('category');
    expect(batch?.reads).toEqual([]);
    expect(result.created.map((notice) => notice.id)).toEqual(['OP-NEW']);
  });

  it('records the read time and new listing hash of unchanged notices from a listing source', async () => {
    const store = new FakeNoticeStore(
      new Map([['EBRD-1', { contentHash: 'same', categorySource: 'rules' }]]),
    );
    const writer = new NoticeWriter(store, new FixedClock(now));
    await writer.write(
      [
        sourceNotice({
          id: 'EBRD-1',
          source: 'ebrd',
          contentHash: 'same',
          listingHash: 'listing-2',
        }),
      ],
      { listingRead: true },
    );
    expect(store.batches[0]?.reads).toEqual([{ id: 'EBRD-1', listingHash: 'listing-2' }]);
    expect(store.batches[0]?.readAt).toEqual(now);
  });

  it('treats a stored row without a hash as an update, never a duplicate insert', async () => {
    const store = new FakeNoticeStore(
      new Map([['OP-OLD', { contentHash: null, categorySource: null }]]),
    );
    const writer = new NoticeWriter(store, new FixedClock(now));
    const result = await writer.write([sourceNotice({ id: 'OP-OLD' })], { listingRead: false });
    expect(result.plan.update.map((notice) => notice.id)).toEqual(['OP-OLD']);
    expect(store.batches[0]?.inserts).toEqual([]);
  });

  it('dates a content change on a create and a changed hash, never on an unchanged re-read', async () => {
    const store = new FakeNoticeStore(
      new Map([
        ['EBRD-SAME', { contentHash: 'same', categorySource: 'rules' }],
        ['EBRD-CHANGED', { contentHash: 'old', categorySource: 'rules' }],
      ]),
    );
    const writer = new NoticeWriter(store, new FixedClock(now));
    const listed = (id: string, contentHash: string) =>
      sourceNotice({ id, source: 'ebrd', contentHash, listingHash: `${id}-listing` });
    await writer.write(
      [listed('EBRD-NEW', 'new'), listed('EBRD-SAME', 'same'), listed('EBRD-CHANGED', 'changed')],
      { listingRead: true },
    );
    const [batch] = store.batches;
    expect(batch?.inserts[0]?.contentChangedAt).toEqual(now);
    expect(batch?.updates[0]?.set.contentChangedAt).toEqual(now);
    expect(batch?.reads).toEqual([{ id: 'EBRD-SAME', listingHash: 'EBRD-SAME-listing' }]);
    // The re-read writes its bookkeeping and nothing else.
    expect(readColumns({ id: 'EBRD-SAME', listingHash: 'EBRD-SAME-listing' }, now)).toEqual({
      listingHash: 'EBRD-SAME-listing',
      detailFetchedAt: now,
      lastSyncedAt: now,
    });
  });

  it('writes nothing for an empty page', async () => {
    const store = new FakeNoticeStore();
    const writer = new NoticeWriter(store, new FixedClock(now));
    await writer.write([], { listingRead: false });
    expect(store.batches).toEqual([]);
  });
});

describe('planFollowUps', () => {
  const written = {
    id: 'OP-1',
    noticeType: 'Request for Expression of Interest',
    deadlineAt: new Date('2026-10-15T12:00:00.000Z'),
    publishedOn: '2026-09-01',
    countries: ['Uzbekistan'],
    hasBody: true,
  };
  const result = (
    created: readonly (typeof written)[],
    updated: readonly (typeof written)[] = [],
  ) => ({
    plan: { create: [], update: [], unchangedIds: [] },
    created,
    updated,
  });

  it('plans the free follow-ups, the rule read included, while the paid flags are off', () => {
    const plan = planFollowUps([result([written])], { now, features: TEST_FEATURES });
    expect(plan).toEqual({
      parseAwards: false,
      discoverLinks: true,
      instantDigest: true,
      indexNoticeIds: [],
      extractNoticeIds: [written.id],
      classifyNoticeIds: [],
    });
  });

  it('extracts only new open opportunities in the focus group', () => {
    const features = { ...TEST_FEATURES, extraction: true, indexing: true };
    const outside = { ...written, id: 'OP-2', countries: ['India'] };
    const closed = { ...written, id: 'OP-3', deadlineAt: new Date('2026-09-01T00:00:00.000Z') };
    const changed = { ...written, id: 'OP-4' };
    const plan = planFollowUps([result([written, outside, closed], [changed])], { now, features });
    expect(plan.extractNoticeIds).toEqual(['OP-1']);
    expect(plan.indexNoticeIds).toEqual(['OP-1', 'OP-2', 'OP-3', 'OP-4']);
  });

  it('parses awards when an award notice changed, and sends no digest without new notices', () => {
    const award = { ...written, noticeType: 'Contract Award', hasBody: true };
    const plan = planFollowUps([result([], [award])], { now, features: TEST_FEATURES });
    expect(plan.parseAwards).toBe(true);
    expect(plan.discoverLinks).toBe(false);
    expect(plan.instantDigest).toBe(false);
  });
});
