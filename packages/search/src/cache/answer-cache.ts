import { ANSWER_CACHE_TTL_SECONDS, SEMANTIC_CACHE_THRESHOLD } from '@pintell/ai/chat';
import type { JsonObject } from '@pintell/contracts';
import type { Executor } from '@pintell/db';

import {
  DEFAULT_EF_SEARCH,
  VectorCapabilityProbe,
  vectorLiteral,
  withVectorSession,
} from '../vector/pgvector.js';
import {
  type AnswerScope,
  type AnswerToCache,
  type CachedPayload,
  cacheablePayload,
  cacheKeys,
  type CacheKeys,
  readStoredAnswer,
  storedAnswer,
} from './entry.js';
import {
  clearQuery,
  countHitQuery,
  deleteExpiredQuery,
  exactHitQuery,
  forgetQuery,
  pruneQuery,
  semanticCandidatesQuery,
  upsertEntryQuery,
} from './statements.js';

/** Entries kept at most (legacy `RAG_CACHE_MAX_ENTRIES`). */
export const CACHE_MAX_ENTRIES = 5_000;

/**
 * Chance that a write also sweeps. The legacy swept every 50th write of one
 * process; a probability does the same across any number of replicas without
 * a shared counter, and most writes pay nothing.
 */
export const SWEEP_PROBABILITY = 1 / 50;

/** Nearest stored questions read per semantic lookup: the best one may fail its shape check. */
const SEMANTIC_CANDIDATES = 3;

export interface AnswerCacheOptions {
  ttlSeconds?: number;
  semanticThreshold?: number;
  maxEntries?: number;
  sweepProbability?: number;
  /** In [0, 1). */
  random?: () => number;
  now?: () => Date;
  capabilities?: VectorCapabilityProbe;
}

export interface CacheLookupInput {
  question: string;
  scope: AnswerScope;
  /** The question's query embedding, computed once for cache and retrieval; null skips the semantic tier. */
  embedding: readonly number[] | null;
}

export interface CachedAnswer extends CachedPayload {
  /** Reported per answer, so a hit rate can be measured per tier. */
  tier: 'exact' | 'semantic';
  /** Cosine similarity of the asked question to the stored one; 1 on the exact tier. */
  similarity: number;
  /** The stored question, so a reader can be told what was matched. */
  question: string;
  ageSeconds: number;
  model: string | null;
}

export interface CacheStoreInput extends AnswerToCache {
  question: string;
  scope: AnswerScope;
  embedding: readonly number[] | null;
  model: string | null;
}

export type CacheStoreResult =
  | { stored: true; swept: { expired: number; pruned: number } | null }
  | {
      stored: false;
      /**
       * `no_embedding`: `answer_cache.embedding` is required, so without a
       * query vector nothing is stored — not even for the exact tier.
       */
      reason: 'not_cacheable' | 'no_embedding';
    };

interface StoredEntry {
  id: string;
  answer: JsonObject;
  createdAt: Date;
  model: string | null;
}

/**
 * The semantic answer cache (legacy D57) in PostgreSQL. Two tiers: exact (a
 * hash of the normalised question within its scope — no embedding call, the
 * only path fast enough to answer in tens of milliseconds) and semantic (the
 * question's vector at cosine ≥ 0.92 within the same scope, which still pays
 * one embedding call and saves the model call).
 *
 * A cache entry is never a source: it lives in its own table and nothing in
 * retrieval reads it. Errors propagate; the chat treats a failed lookup as a
 * miss and logs it.
 */
export class AnswerCache {
  private readonly probe: VectorCapabilityProbe;
  private readonly ttlSeconds: number;
  private readonly now: () => Date;
  private readonly random: () => number;

  constructor(
    private readonly db: Executor,
    private readonly options: AnswerCacheOptions = {},
  ) {
    this.probe = options.capabilities ?? new VectorCapabilityProbe(db);
    this.ttlSeconds = options.ttlSeconds ?? ANSWER_CACHE_TTL_SECONDS;
    this.now = options.now ?? (() => new Date());
    this.random = options.random ?? Math.random;
  }

  async lookup(input: CacheLookupInput): Promise<CachedAnswer | null> {
    const question = input.question.trim();
    if (question === '') {
      return null;
    }
    const now = this.now();
    const keys = cacheKeys(question, input.scope);
    const exact = await this.exact(keys, now);
    if (exact !== null || input.embedding === null) {
      return exact;
    }
    return this.semantic(keys.scopeKey, input.embedding, now);
  }

  async store(input: CacheStoreInput): Promise<CacheStoreResult> {
    const payload = cacheablePayload(input);
    if (payload === null) {
      return { stored: false, reason: 'not_cacheable' };
    }
    if (input.embedding === null) {
      return { stored: false, reason: 'no_embedding' };
    }
    vectorLiteral(input.embedding);
    const now = this.now();
    const keys = cacheKeys(input.question, input.scope);
    await upsertEntryQuery(this.db, {
      scopeKey: keys.scopeKey,
      questionHash: keys.questionHash,
      questionNormalized: keys.questionNormalized,
      locale: input.scope.locale,
      embedding: [...input.embedding],
      answer: storedAnswer(input.question, payload),
      model: input.model,
      createdAt: now,
      expiresAt: new Date(now.getTime() + this.ttlSeconds * 1000),
    });
    const due = this.random() < (this.options.sweepProbability ?? SWEEP_PROBABILITY);
    return { stored: true, swept: due ? await this.sweep() : null };
  }

  /** Drops expired entries and the oldest beyond the cap; the `expire-answer-cache` job calls it hourly. */
  async sweep(): Promise<{ expired: number; pruned: number }> {
    const expired = await deleteExpiredQuery(this.db, this.now());
    const pruned = await pruneQuery(this.db, this.options.maxEntries ?? CACHE_MAX_ENTRIES);
    return { expired: expired.length, pruned: pruned.length };
  }

  /** Forgets everything — for an operator who changed the prompt without bumping the cache version. */
  async clear(): Promise<number> {
    return (await clearQuery(this.db)).length;
  }

  private async exact(keys: CacheKeys, now: Date): Promise<CachedAnswer | null> {
    const [entry] = await exactHitQuery(this.db, keys, now);
    return entry === undefined ? null : this.served(entry, 'exact', 1, now);
  }

  private async semantic(
    scopeKey: string,
    vector: readonly number[],
    now: Date,
  ): Promise<CachedAnswer | null> {
    const threshold = this.options.semanticThreshold ?? SEMANTIC_CACHE_THRESHOLD;
    const capabilities = await this.probe.read();
    const candidates = await withVectorSession(
      this.db,
      // The scope filter is selective by construction: without iterative
      // scans the nearest questions of other scopes would crowd this one out.
      { efSearch: DEFAULT_EF_SEARCH, iterativeScan: capabilities.iterativeScan },
      (tx) =>
        semanticCandidatesQuery(tx, {
          scopeKey,
          vector,
          now,
          maxDistance: 1 - threshold,
          limit: SEMANTIC_CANDIDATES,
        }).execute(),
    );
    for (const candidate of candidates) {
      const served = await this.served(candidate, 'semantic', 1 - candidate.distance, now);
      if (served !== null) {
        await countHitQuery(this.db, candidate.id, now);
        return served;
      }
    }
    return null;
  }

  /** An entry this build cannot serve is deleted rather than matched again on every question. */
  private async served(
    entry: StoredEntry,
    tier: CachedAnswer['tier'],
    similarity: number,
    now: Date,
  ): Promise<CachedAnswer | null> {
    const stored = readStoredAnswer(entry.answer, entry.createdAt, now, this.ttlSeconds);
    if (stored === null) {
      await forgetQuery(this.db, entry.id);
      return null;
    }
    return {
      ...stored,
      tier,
      similarity,
      ageSeconds: Math.max(0, Math.floor((now.getTime() - entry.createdAt.getTime()) / 1000)),
      model: entry.model,
    };
  }
}
