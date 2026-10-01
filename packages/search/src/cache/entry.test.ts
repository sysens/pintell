import { ANSWER_CACHE_TTL_SECONDS, ANSWER_CACHE_VERSION } from '@pintell/ai/chat';
import type { ChatSource } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  type AnswerToCache,
  cacheablePayload,
  cacheKeys,
  readStoredAnswer,
  storedAnswer,
} from './entry.js';

function passage(index: number, chunkId: string): ChatSource {
  return {
    index,
    type: 'notice',
    noticeId: 'OP1',
    documentId: null,
    chunkId,
    title: 'Supervision of the Nurek road',
    page: null,
    snippet: 'The consultant shall supervise…',
    citation: { kind: 'text', chunkId, documentId: null, start: 0, end: 40 },
  };
}

function record(index: number): ChatSource {
  return {
    index,
    type: 'record',
    noticeId: 'OP1',
    documentId: null,
    chunkId: null,
    title: 'Tenders open for bids right now',
    page: null,
    snippet: '22 tenders are open for bids.',
    citation: { kind: 'record', noticeId: 'OP1' },
  };
}

function answer(overrides: Partial<AnswerToCache> = {}): AnswerToCache {
  return {
    standalone: true,
    readsPrivate: false,
    degradedReason: null,
    claims: [{ text: 'The consultant supervises the works.', sourceIndexes: [1] }],
    sources: [passage(0, 'c0'), passage(1, 'c1')],
    ...overrides,
  };
}

const scope = { locale: 'uz' as const, noticeId: 'OP1', category: null };

describe('cacheKeys', () => {
  it('matches a question regardless of case, punctuation and spacing', () => {
    expect(cacheKeys('Silva e-maili qanday?', scope).questionHash).toBe(
      cacheKeys('  silva   e maili QANDAY ', scope).questionHash,
    );
    expect(cacheKeys('Silva e-maili qanday?', scope).questionNormalized).toBe(
      'silva e maili qanday',
    );
  });

  it('keys locale, notice and category into the scope, matched exactly', () => {
    expect(cacheKeys('q', scope).scopeKey).toBe('uz|OP1|-');
    const base = cacheKeys('Bid security amount?', scope).questionHash;
    expect(cacheKeys('Bid security amount?', { ...scope, locale: 'ru' }).questionHash).not.toBe(
      base,
    );
    expect(cacheKeys('Bid security amount?', { ...scope, noticeId: null }).questionHash).not.toBe(
      base,
    );
    expect(cacheKeys('Bid security amount?', { ...scope, category: 'it' }).questionHash).not.toBe(
      base,
    );
  });

  it('stamps the exact key with the cache version, so a new shape simply misses', () => {
    expect(
      cacheKeys('q', scope).questionHash.startsWith(`chat:answer:${ANSWER_CACHE_VERSION}:`),
    ).toBe(true);
  });
});

describe('cacheablePayload', () => {
  it('stores an answer resting on passages, as claims and sources together', () => {
    expect(cacheablePayload(answer())).toEqual({
      claims: answer().claims,
      sources: answer().sources,
    });
  });

  it('never stores a follow-up, a degraded answer or an empty one', () => {
    expect(cacheablePayload(answer({ standalone: false }))).toBeNull();
    expect(cacheablePayload(answer({ degradedReason: 'model_unavailable' }))).toBeNull();
    expect(cacheablePayload(answer({ claims: [] }))).toBeNull();
  });

  it('never stores an answer read from an organization’s own upload', () => {
    expect(cacheablePayload(answer({ readsPrivate: true }))).toBeNull();
  });

  it('never stores an answer citing a live record', () => {
    const cites = answer({
      sources: [passage(0, 'c0'), record(1)],
      claims: [{ text: '22 tenders are open.', sourceIndexes: [1] }],
    });
    expect(cacheablePayload(cites)).toBeNull();
  });

  it('drops an uncited record and renumbers what remains', () => {
    const payload = cacheablePayload(
      answer({
        sources: [record(0), passage(1, 'c1'), passage(2, 'c2')],
        claims: [{ text: 'Supervision is in scope.', sourceIndexes: [2] }],
      }),
    );
    expect(payload?.sources.map((source) => [source.index, source.chunkId])).toEqual([
      [0, 'c1'],
      [1, 'c2'],
    ]);
    expect(payload?.claims).toEqual([{ text: 'Supervision is in scope.', sourceIndexes: [1] }]);
  });
});

describe('readStoredAnswer', () => {
  const created = new Date('2026-09-24T06:00:00Z');
  const payload = { claims: answer().claims, sources: answer().sources };
  const stored = storedAnswer('  Who supervises?  ', payload);
  const at = (seconds: number): Date => new Date(created.getTime() + seconds * 1000);

  it('serves a fresh entry with its question', () => {
    expect(readStoredAnswer(stored, created, at(60))).toEqual({
      question: 'Who supervises?',
      ...payload,
    });
  });

  it('refuses an entry past its TTL even before the sweep removes it', () => {
    expect(readStoredAnswer(stored, created, at(ANSWER_CACHE_TTL_SECONDS - 1))).not.toBeNull();
    expect(readStoredAnswer(stored, created, at(ANSWER_CACHE_TTL_SECONDS + 1))).toBeNull();
  });

  it('refuses another cache version or a shape it cannot read', () => {
    expect(readStoredAnswer({ ...stored, version: 'v1' }, created, at(1))).toBeNull();
    expect(readStoredAnswer({ ...stored, claims: 'nope' }, created, at(1))).toBeNull();
  });

  it('refuses citations that do not line up with the sources', () => {
    const shifted = storedAnswer('q', {
      claims: [{ text: 'x', sourceIndexes: [5] }],
      sources: payload.sources,
    });
    expect(readStoredAnswer(shifted, created, at(1))).toBeNull();
  });
});
