import type { ChatSource } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { mockDb } from '../__fixtures__/sql.js';
import { AnswerCache, type CacheStoreInput } from './answer-cache.js';

// Every case below returns before the first statement: the mock would throw if one ran.
const cache = new AnswerCache(mockDb);

const source: ChatSource = {
  index: 0,
  type: 'document',
  noticeId: 'OP1',
  documentId: null,
  chunkId: 'c0',
  title: 'Terms of Reference',
  page: 3,
  snippet: 'Average annual turnover of USD 2 million.',
  citation: { kind: 'text', chunkId: 'c0', documentId: null, start: 0, end: 42 },
};

function input(overrides: Partial<CacheStoreInput> = {}): CacheStoreInput {
  return {
    question: 'What turnover is required?',
    scope: { locale: 'en', noticeId: 'OP1', category: null },
    embedding: null,
    model: 'claude-opus-5',
    standalone: true,
    readsPrivate: false,
    degradedReason: null,
    claims: [{ text: 'USD 2 million a year.', sourceIndexes: [0] }],
    sources: [source],
    ...overrides,
  };
}

describe('AnswerCache.store', () => {
  it('declines what the cache rules forbid before touching the database', async () => {
    await expect(cache.store(input({ degradedReason: 'model_unavailable' }))).resolves.toEqual({
      stored: false,
      reason: 'not_cacheable',
    });
    await expect(cache.store(input({ standalone: false }))).resolves.toEqual({
      stored: false,
      reason: 'not_cacheable',
    });
    await expect(cache.store(input({ readsPrivate: true }))).resolves.toEqual({
      stored: false,
      reason: 'not_cacheable',
    });
  });

  it('stores nothing without a query vector: the semantic column is required', async () => {
    await expect(cache.store(input())).resolves.toEqual({ stored: false, reason: 'no_embedding' });
  });

  it('refuses a vector of the wrong width as a programmer error', async () => {
    await expect(cache.store(input({ embedding: [0.1, 0.2] }))).rejects.toThrow(RangeError);
  });
});

describe('AnswerCache.lookup', () => {
  it('misses a blank question without a query', async () => {
    await expect(
      cache.lookup({
        question: '   ',
        scope: { locale: 'uz', noticeId: null, category: null },
        embedding: null,
      }),
    ).resolves.toBeNull();
  });
});
