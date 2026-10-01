import { createHash } from 'node:crypto';

import type { Locale } from '@pintell/contracts';

import type { ChatClaim } from './answer.js';
import type { ChatSource } from './sources.js';

/**
 * Rules of the answer cache (the store itself lives in `@pintell/search`). A
 * hit that should have been a miss is not a slow answer, it is a wrong one
 * delivered instantly with citations attached, so these rules are mostly
 * about what is withheld.
 */

/** Bumped when the stored shape changes; an older entry then simply misses. */
export const ANSWER_CACHE_VERSION = 'v2';

/**
 * Semantic-tier similarity floor, measured with gemini-embedding-001 at 768
 * dimensions: a near-identical rewording scored 0.972, looser Uzbek synonymy
 * 0.77–0.87, an unrelated question 0.53. 0.92 serves the first and not the
 * rest — a miss costs one model call; a false hit costs a wrong answer.
 */
export const SEMANTIC_CACHE_THRESHOLD = 0.92;

export const ANSWER_CACHE_TTL_SECONDS = 6 * 60 * 60;

/**
 * The bucket a question belongs to, matched exactly: the same words asked on a
 * notice page and on the search page are two questions, and an answer in Uzbek
 * does not answer a Russian question.
 */
export function answerCacheScope(scope: {
  locale: Locale;
  noticeId: string | null;
  category: string | null;
}): string {
  return `${scope.locale}|${scope.noticeId ?? '-'}|${scope.category ?? '-'}`;
}

/** The question as the exact tier keys it: case-folded, unpunctuated, single-spaced. */
export function normaliseQuestion(question: string): string {
  return question
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

export function exactAnswerCacheKey(question: string, scope: string): string {
  const digest = createHash('sha256')
    .update(`${scope}\u0000${normaliseQuestion(question)}`, 'utf8')
    .digest('hex');
  return `chat:answer:${ANSWER_CACHE_VERSION}:${digest}`;
}

export interface CacheCandidate {
  /** False for a follow-up: its words do not identify it, the thread does. */
  standalone: boolean;
  /**
   * True when any source is an organization's own upload. The cache is shared by
   * every organization (its scope is locale, notice and category), so such an
   * answer — snippets included — would reach readers who may not see that file.
   */
  readsPrivate: boolean;
  /** Set when the answer was produced without a model or without full retrieval. */
  degradedReason: string | null;
  claims: readonly ChatClaim[];
  sources: readonly ChatSource[];
}

/**
 * Whether an answer may be stored. Never: a follow-up; an answer read from an
 * organization's private upload (the cache is shared across organizations); a
 * degraded or no-model answer (a state of the deployment at one instant, which
 * a cache would serve for hours after it cleared); an empty answer; an answer
 * citing a record source ("22 tenders are open" is true for a minute). The
 * legacy rule refused any answer merely *carrying* a record — and every
 * unscoped request carries the open-tenders record, so nothing unscoped was
 * ever cached.
 */
export function isCacheableAnswer(candidate: CacheCandidate): boolean {
  if (
    !candidate.standalone ||
    candidate.readsPrivate ||
    candidate.degradedReason !== null ||
    candidate.claims.length === 0
  ) {
    return false;
  }
  return !candidate.claims.some((claim) =>
    claim.sources.some((index) => candidate.sources[index]?.kind !== 'passage'),
  );
}

/**
 * The value to store: claims with the sources they were written against, as
 * one value. Uncited records are removed (their content is about "now") and
 * the citations renumbered, so a later hit never shows a stale count.
 */
export function cacheableCopy(candidate: CacheCandidate): {
  claims: ChatClaim[];
  sources: ChatSource[];
} {
  const renumber = new Map<number, number>();
  const sources: ChatSource[] = [];
  candidate.sources.forEach((source, index) => {
    if (source.kind === 'passage') {
      renumber.set(index, sources.length);
      sources.push(source);
    }
  });
  const claims = candidate.claims.map((claim) => ({
    text: claim.text,
    sources: claim.sources.flatMap((index) => {
      const mapped = renumber.get(index);
      return mapped === undefined ? [] : [mapped];
    }),
  }));
  return { claims, sources };
}

/** An entry is served only while fresh and in the current shape; the age check runs on read, not only in sweeps. */
export function isUsableCacheEntry(entry: {
  version: string;
  storedAtMs: number;
  nowMs: number;
  ttlSeconds?: number;
}): boolean {
  const age = entry.nowMs - entry.storedAtMs;
  const ttlMs = (entry.ttlSeconds ?? ANSWER_CACHE_TTL_SECONDS) * 1000;
  return entry.version === ANSWER_CACHE_VERSION && entry.storedAtMs > 0 && age >= 0 && age <= ttlMs;
}
