import { EmbeddingUnavailable } from '@pintell/ai/embeddings';
import { contentHash, noticeSourceKey } from '@pintell/search';
import { describe, expect, it } from 'vitest';

import {
  FixedClock,
  RecordingJobProducer,
  RecordingReporter,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import { FollowUpQueue } from '../extract/follow-ups.js';
import { embedding, MemoryIndexStore, RecordingIndexer } from './__fixtures__/index-fakes.js';
import { IndexNoticeHandler } from './index-notice.handler.js';

const now = new Date('2026-09-24T08:00:00.000Z');
const context = testContext({ queue: 'index', name: 'index-notice' });
const BODY =
  '<p>The Ministry invites eligible consulting firms to express interest.</p>' +
  '<p>The assignment covers supervision of road works in two regions.</p>';

function setup(indexing = true) {
  const store = new MemoryIndexStore();
  store.notices.set('OP-OPEN', {
    id: 'OP-OPEN',
    noticeType: 'Request for Expression of Interest',
    bodyHtml: BODY,
    deadlineAt: new Date('2026-10-01T00:00:00.000Z'),
  });
  store.notices.set('OP-AWARD', {
    id: 'OP-AWARD',
    noticeType: 'Contract Award',
    bodyHtml: BODY,
    deadlineAt: null,
  });
  const indexer = new RecordingIndexer();
  const jobs = new RecordingJobProducer();
  const handler = new IndexNoticeHandler(
    store,
    jobs,
    new FollowUpQueue(new RecordingReporter()),
    new FixedClock(now),
    indexer,
    embedding(),
    testSettings({ indexing }),
  );
  return { store, indexer, jobs, handler };
}

describe('IndexNoticeHandler', () => {
  it('embeds nothing while INDEXING_ENABLED is off', async () => {
    const { handler, indexer } = setup(false);
    await expect(handler.handle({ noticeId: 'OP-OPEN' }, context)).resolves.toEqual({
      skipped: 'indexing_disabled',
    });
    expect(indexer.decided).toEqual([]);
  });

  it('decides before chunking, then indexes sentence chunks of the canonical body', async () => {
    const { handler, indexer } = setup();
    const result = await handler.handle({ noticeId: 'OP-OPEN' }, context);
    const [decided] = indexer.decided;
    expect(decided).toMatchObject({
      sourceKey: noticeSourceKey('OP-OPEN'),
      embedModel: 'test-embedding-001',
    });
    const [input] = indexer.indexed;
    expect(input).toMatchObject({ kind: 'notice', noticeId: 'OP-OPEN' });
    expect(input?.contentHash).toBe(decided?.contentHash);
    expect(input?.chunks.length).toBeGreaterThan(0);
    expect(input?.chunks.map((chunk) => chunk.ordinal)).toEqual(
      input?.chunks.map((_chunk, index) => index),
    );
    expect(indexer.classified).toEqual([['OP-OPEN']]);
    expect(result).toMatchObject({ status: 'indexed', stamped: 1 });
  });

  it('hands a current source over without chunks, so it is only re-stamped and marked checked', async () => {
    const { handler, indexer } = setup();
    indexer.decision = { index: false, reason: 'current' };
    const result = await handler.handle({ noticeId: 'OP-OPEN' }, context);
    expect(indexer.indexed[0]?.chunks).toEqual([]);
    expect(result).toMatchObject({ status: 'skipped', reason: 'current', stamped: 0 });
  });

  it('files an award notice as an award and computes no neighbours for it', async () => {
    const { handler, indexer, jobs } = setup();
    await handler.handle({ noticeId: 'OP-AWARD' }, context);
    expect(indexer.indexed[0]?.kind).toBe('award');
    expect(jobs.named('compute-neighbours')).toEqual([]);
  });

  it('queues neighbours for an open opportunity once its chunks exist (L-39)', async () => {
    const { handler, jobs } = setup();
    await handler.handle({ noticeId: 'OP-OPEN' }, context);
    expect(jobs.named('compute-neighbours')[0]?.inputs).toEqual([{ noticeId: 'OP-OPEN' }]);
  });

  it('reports a failed embedding without queueing neighbours', async () => {
    const { handler, indexer, jobs } = setup();
    indexer.result = () => ({
      status: 'failed',
      reason: 'new',
      failure: 'not_configured',
      error: new EmbeddingUnavailable('not_configured', 'no key'),
      removed: 0,
    });
    const result = await handler.handle({ noticeId: 'OP-OPEN' }, context);
    expect(result).toMatchObject({ status: 'failed', failure: 'not_configured', stamped: 0 });
    expect(jobs.named('compute-neighbours')).toEqual([]);
  });

  it('records an empty body as empty rather than failing', async () => {
    const { handler, indexer, store } = setup();
    store.notices.set('OP-EMPTY', {
      id: 'OP-EMPTY',
      noticeType: 'General Procurement Notice',
      bodyHtml: null,
      deadlineAt: null,
    });
    await handler.handle({ noticeId: 'OP-EMPTY' }, context);
    expect(indexer.indexed[0]).toMatchObject({ chunks: [], contentHash: contentHash('') });
  });
});
