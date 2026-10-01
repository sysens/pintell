import { describe, expect, it } from 'vitest';

import {
  ANSWER_CACHE_VERSION,
  answerCacheScope,
  cacheableCopy,
  exactAnswerCacheKey,
  isCacheableAnswer,
  isUsableCacheEntry,
  normaliseQuestion,
} from './cache-rules.js';
import type { ChatSource } from './sources.js';

const passage: ChatSource = {
  kind: 'passage',
  id: 'c1',
  noticeId: 'OP-1',
  title: 'Road works',
  content: 'Turnover of USD 22.4m.',
  sourceType: 'notice',
  tenderOpen: true,
};
const record: ChatSource = {
  kind: 'record',
  id: 'record:open-tenders',
  noticeId: null,
  title: 'Tenders open for bids right now',
  content: '22 tenders are open for bids.',
};
const claim = (sources: number[]) => ({ text: 'A claim.', sources });
const base = {
  standalone: true,
  readsPrivate: false,
  degradedReason: null,
  sources: [passage, record],
};

describe('exact-tier keys', () => {
  it('ignores punctuation and case', () => {
    expect(normaliseQuestion('Silva e-maili  qanday?')).toBe(
      normaliseQuestion('silva e maili qanday'),
    );
    const scope = answerCacheScope({ locale: 'uz', noticeId: null, category: null });
    expect(exactAnswerCacheKey('Silva e-maili qanday?', scope)).toBe(
      exactAnswerCacheKey('silva e-maili qanday', scope),
    );
  });

  it('keeps languages and notices in separate scopes', () => {
    const uz = answerCacheScope({ locale: 'uz', noticeId: null, category: null });
    const ru = answerCacheScope({ locale: 'ru', noticeId: null, category: null });
    const notice = answerCacheScope({ locale: 'uz', noticeId: 'OP-1', category: null });
    expect(new Set([uz, ru, notice]).size).toBe(3);
    expect(exactAnswerCacheKey('q', uz)).not.toBe(exactAnswerCacheKey('q', ru));
    expect(exactAnswerCacheKey('q', uz)).toMatch(
      new RegExp(`^chat:answer:${ANSWER_CACHE_VERSION}:[0-9a-f]{64}$`),
    );
  });
});

describe('what is never cached', () => {
  it('stores a standalone answer citing passages only', () => {
    expect(isCacheableAnswer({ ...base, claims: [claim([0])] })).toBe(true);
  });

  it('refuses an answer citing a record — it is about now', () => {
    expect(isCacheableAnswer({ ...base, claims: [claim([0]), claim([1])] })).toBe(false);
  });

  it('refuses an answer read from an organization’s own upload — the cache is shared', () => {
    expect(isCacheableAnswer({ ...base, readsPrivate: true, claims: [claim([0])] })).toBe(false);
  });

  it('refuses a degraded answer, a follow-up and an empty answer', () => {
    expect(
      isCacheableAnswer({ ...base, degradedReason: 'model_failed', claims: [claim([0])] }),
    ).toBe(false);
    expect(isCacheableAnswer({ ...base, standalone: false, claims: [claim([0])] })).toBe(false);
    expect(isCacheableAnswer({ ...base, claims: [] })).toBe(false);
  });

  it('drops uncited records from the stored copy and renumbers the citations', () => {
    const copy = cacheableCopy({ ...base, sources: [record, passage], claims: [claim([1])] });
    expect(copy.sources).toEqual([passage]);
    expect(copy.claims).toEqual([claim([0])]);
  });
});

describe('entry freshness', () => {
  const now = 1_000_000_000;
  it('serves only fresh entries in the current shape', () => {
    expect(
      isUsableCacheEntry({ version: ANSWER_CACHE_VERSION, storedAtMs: now - 1000, nowMs: now }),
    ).toBe(true);
    expect(
      isUsableCacheEntry({
        version: ANSWER_CACHE_VERSION,
        storedAtMs: now - 7 * 3_600_000,
        nowMs: now,
      }),
    ).toBe(false);
    expect(isUsableCacheEntry({ version: 'v1', storedAtMs: now - 1000, nowMs: now })).toBe(false);
    expect(isUsableCacheEntry({ version: ANSWER_CACHE_VERSION, storedAtMs: 0, nowMs: now })).toBe(
      false,
    );
  });
});
