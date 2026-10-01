import type { ChatSource } from '@pintell/contracts';
import {
  answerCache,
  createDatabase,
  type Database,
  type DatabaseHandle,
  EMBEDDING_DIMENSIONS,
  type Transaction,
} from '@pintell/db';
import { sql, TransactionRollbackError } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';

import { AnswerCache, type CacheStoreInput } from './answer-cache.js';

// The answer cache executed by PostgreSQL + pgvector: the upsert on the scope/question
// key, the HNSW cosine search inside its `set_config` transaction, timestamp comparisons
// with bound parameters, and the sweeps. Every test runs in a transaction that is rolled
// back, in the throwaway database of `vitest.int.config.ts`.

const DATABASE_URL = inject('itDatabaseUrl');
const T0 = new Date('2026-09-24T08:00:00.000Z');
const TTL_SECONDS = 3600;
const SCOPE = { locale: 'en' as const, noticeId: 'OP-IT-1', category: null };

/** A unit vector at `degrees` from the first axis, in the plane of the first two. */
function direction(degrees: number): number[] {
  const radians = (degrees * Math.PI) / 180;
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  vector[0] = Math.cos(radians);
  vector[1] = Math.sin(radians);
  return vector;
}

const source: ChatSource = {
  index: 0,
  type: 'document',
  noticeId: 'OP-IT-1',
  documentId: null,
  chunkId: 'c0',
  title: 'Terms of Reference',
  page: 3,
  snippet: 'Average annual turnover of USD 2 million.',
  citation: { kind: 'text', chunkId: 'c0', documentId: null, start: 0, end: 42 },
};

function answer(question: string, embedding: number[], scope = SCOPE): CacheStoreInput {
  return {
    question,
    scope,
    embedding,
    model: 'claude-opus-5',
    standalone: true,
    readsPrivate: false,
    degradedReason: null,
    claims: [{ text: 'USD 2 million a year.', sourceIndexes: [0] }],
    sources: [source],
  };
}

async function rolledBack(db: Database, work: (tx: Transaction) => Promise<void>): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await work(tx);
      tx.rollback();
    });
  } catch (error) {
    if (!(error instanceof TransactionRollbackError)) {
      throw error;
    }
  }
}

describe.skipIf(DATABASE_URL === undefined)('answer cache against PostgreSQL', () => {
  let handle: DatabaseHandle;
  let clock = T0;
  const cacheOn = (tx: Transaction, maxEntries?: number) =>
    new AnswerCache(tx, {
      ttlSeconds: TTL_SECONDS,
      now: () => clock,
      random: () => 0.99,
      ...(maxEntries === undefined ? {} : { maxEntries }),
    });

  beforeAll(() => {
    handle = createDatabase({
      url: DATABASE_URL ?? '',
      maxConnections: 2,
      applicationName: 'pintell-it',
    });
  });

  afterAll(async () => {
    await handle.close();
  });

  it('stores an answer and serves the same question from the exact tier', () =>
    rolledBack(handle.db, async (tx) => {
      clock = T0;
      const cache = cacheOn(tx);
      expect(await cache.store(answer('What turnover is required?', direction(0)))).toEqual({
        stored: true,
        swept: null,
      });
      clock = new Date(T0.getTime() + 60_000);
      const hit = await cache.lookup({
        question: '  what TURNOVER is required? ',
        scope: SCOPE,
        embedding: null,
      });
      expect(hit).toMatchObject({ tier: 'exact', similarity: 1, ageSeconds: 60 });
      expect(hit?.claims).toEqual([{ text: 'USD 2 million a year.', sourceIndexes: [0] }]);
      const [row] = await tx.select().from(answerCache);
      expect(row).toMatchObject({ hitCount: 1, lastHitAt: clock });
    }));

  it('serves a near question semantically, within its scope only', () =>
    rolledBack(handle.db, async (tx) => {
      clock = T0;
      const cache = cacheOn(tx);
      await cache.store(answer('What turnover is required?', direction(0)));
      const asked = { question: 'Minimum yearly revenue?', scope: SCOPE };
      const near = await cache.lookup({ ...asked, embedding: direction(10) });
      expect(near).toMatchObject({ tier: 'semantic', question: 'What turnover is required?' });
      expect(near?.similarity).toBeCloseTo(Math.cos(Math.PI / 18), 4);
      expect(await cache.lookup({ ...asked, embedding: direction(30) })).toBeNull();
      expect(
        await cache.lookup({
          ...asked,
          scope: { ...SCOPE, locale: 'ru' },
          embedding: direction(0),
        }),
      ).toBeNull();
      expect(
        await cache.lookup({
          ...asked,
          scope: { ...SCOPE, noticeId: 'OP-IT-2' },
          embedding: direction(0),
        }),
      ).toBeNull();
    }));

  it('overwrites the same question instead of accumulating rows', () =>
    rolledBack(handle.db, async (tx) => {
      clock = T0;
      const cache = cacheOn(tx);
      await cache.store(answer('What turnover is required?', direction(0)));
      await cache.lookup({ question: 'What turnover is required?', scope: SCOPE, embedding: null });
      await cache.store(answer('What turnover is required?', direction(5)));
      const rows = await tx.select().from(answerCache);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ hitCount: 0, lastHitAt: null });
    }));

  it('never serves an expired entry, and the sweep deletes it and trims to the cap', () =>
    rolledBack(handle.db, async (tx) => {
      clock = T0;
      await cacheOn(tx).store(answer('Oldest question?', direction(0)));
      clock = new Date(T0.getTime() + 1000);
      await cacheOn(tx).store(answer('Middle question?', direction(40)));
      clock = new Date(T0.getTime() + 2000);
      await cacheOn(tx).store(answer('Newest question?', direction(80)));

      clock = new Date(T0.getTime() + (TTL_SECONDS + 1) * 1000);
      const lookup = { question: 'Oldest question?', scope: SCOPE, embedding: direction(0) };
      expect(await cacheOn(tx).lookup(lookup)).toBeNull();

      clock = new Date(T0.getTime() + TTL_SECONDS * 1000 + 500);
      expect(await cacheOn(tx, 1).sweep()).toEqual({ expired: 1, pruned: 1 });
      const left = await tx.select({ question: answerCache.questionNormalized }).from(answerCache);
      expect(left).toEqual([{ question: 'newest question' }]);
      expect(await cacheOn(tx).clear()).toBe(1);
    }));

  it('forgets an entry this build cannot read instead of matching it forever', () =>
    rolledBack(handle.db, async (tx) => {
      clock = T0;
      const cache = cacheOn(tx);
      await cache.store(answer('What turnover is required?', direction(0)));
      await tx
        .update(answerCache)
        .set({ answer: sql`jsonb_set(${answerCache.answer}, '{version}', '"v0"')` });
      const lookup = { question: 'Turnover?', scope: SCOPE, embedding: direction(1) };
      expect(await cache.lookup(lookup)).toBeNull();
      expect(await tx.select().from(answerCache)).toEqual([]);
    }));
});
