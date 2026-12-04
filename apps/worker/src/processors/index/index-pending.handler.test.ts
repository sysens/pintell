import { type Embedder, keywordOnlyEmbedder } from '@pintell/ai/embeddings';
import { describe, expect, it } from 'vitest';

import {
  FixedClock,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import {
  embedding,
  fakeEmbedder,
  MemoryIndexStore,
  RecordingNeighbours,
} from './__fixtures__/index-fakes.js';
import { IndexPendingHandler, NEIGHBOUR_BUDGET, OPEN_REFRESH_MS } from './index-pending.handler.js';
import { ComputeNeighboursHandler, WarmVectorIndexesHandler } from './neighbours.handler.js';

const now = new Date('2026-09-24T08:00:00.000Z');
const context = testContext({ queue: 'index', name: 'index-pending' });

function setup(indexing: boolean, embedder: Embedder = fakeEmbedder) {
  const store = new MemoryIndexStore();
  store.pending = { noticeIds: ['OP-1', 'OP-2'], documentIds: ['doc-1'] };
  const neighbours = new RecordingNeighbours();
  const jobs = new RecordingJobProducer();
  const handler = new IndexPendingHandler(
    store,
    jobs,
    new FixedClock(now),
    embedding(embedder),
    neighbours,
    testSettings({ indexing }),
  );
  return { store, neighbours, jobs, handler };
}

describe('IndexPendingHandler', () => {
  it('does nothing while INDEXING_ENABLED is off', async () => {
    const { handler, jobs } = setup(false);
    await expect(handler.handle({ limit: 200 }, context)).resolves.toEqual({ enabled: false });
    expect(jobs.calls).toEqual([]);
  });

  it('queues stale notices and documents, then neighbours', async () => {
    const { handler, jobs, neighbours, store } = setup(true);
    neighbours.pending = ['OP-1'];
    store.stale = ['OP-OPEN', 'OP-1'];
    const result = await handler.handle({ limit: 200 }, context);
    expect(jobs.named('index-notice')[0]?.inputs).toEqual([
      { noticeId: 'OP-1' },
      { noticeId: 'OP-2' },
    ]);
    expect(jobs.named('index-document')[0]?.inputs).toEqual([{ documentId: 'doc-1' }]);
    expect(jobs.named('compute-neighbours')[0]?.inputs).toEqual([
      { noticeId: 'OP-1' },
      { noticeId: 'OP-OPEN' },
    ]);
    expect(store.staleQueries[0]).toMatchObject({
      staleBefore: new Date(now.getTime() - OPEN_REFRESH_MS),
      limit: NEIGHBOUR_BUDGET - 1,
    });
    expect(result).toEqual({
      enabled: true,
      notices: 2,
      documents: 1,
      neighbours: 2,
    });
  });

  it('still queues every source without an embedding key, for keyword search', async () => {
    const { handler, jobs, store } = setup(true, keywordOnlyEmbedder);
    const asked: string[] = [];
    const pendingSources = store.pendingSources.bind(store);
    store.pendingSources = (options) => {
      asked.push(options.embedModel);
      return pendingSources(options);
    };
    const result = await handler.handle({ limit: 200 }, context);
    expect(result).toMatchObject({ notices: 2, documents: 1 });
    expect(asked).toEqual(['keyword-only']);
    expect(jobs.named('index-document')[0]?.inputs).toEqual([{ documentId: 'doc-1' }]);
  });

  it('keeps the neighbour work within its budget', async () => {
    const { handler, jobs, neighbours, store } = setup(true);
    neighbours.pending = Array.from(
      { length: NEIGHBOUR_BUDGET + 5 },
      (_, index) => `N-${String(index)}`,
    );
    await handler.handle({ limit: 200 }, context);
    expect(jobs.named('compute-neighbours')[0]?.inputs).toHaveLength(NEIGHBOUR_BUDGET);
    expect(store.staleQueries).toEqual([]);
  });
});

describe('ComputeNeighboursHandler', () => {
  it('reports what the computation found', async () => {
    const neighbours = new RecordingNeighbours();
    const handler = new ComputeNeighboursHandler(neighbours);
    await expect(handler.handle({ noticeId: 'OP-1' })).resolves.toEqual({
      status: 'computed',
      neighbours: 4,
      passages: 0,
    });
    neighbours.outcome = { status: 'ineligible', reason: 'unclassified' };
    await expect(handler.handle({ noticeId: 'OP-2' })).resolves.toEqual({
      status: 'ineligible',
      reason: 'unclassified',
    });
    expect(neighbours.computed).toEqual(['OP-1', 'OP-2']);
  });
});

describe('WarmVectorIndexesHandler', () => {
  it('walks the vector indexes without an embedding call', async () => {
    const store = new MemoryIndexStore();
    const result = await new WarmVectorIndexesHandler(store).handle();
    expect(result).toMatchObject({ warmed: ['chunks_embedding_hnsw_idx'] });
  });
});
