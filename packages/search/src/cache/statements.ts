import { answerCache, excluded, type Executor } from '@pintell/db';
import { and, asc, desc, eq, gt, inArray, lte, sql } from 'drizzle-orm';

import { cosineDistance } from '../vector/pgvector.js';

const entryColumns = {
  id: answerCache.id,
  answer: answerCache.answer,
  createdAt: answerCache.createdAt,
  model: answerCache.model,
};

/**
 * The exact tier, and its hit count, in one statement: the unique
 * (scope_key, question_hash) index answers it without an embedding call.
 */
export function exactHitQuery(
  db: Executor,
  keys: { scopeKey: string; questionHash: string },
  now: Date,
) {
  return db
    .update(answerCache)
    .set({ hitCount: sql`${answerCache.hitCount} + 1`, lastHitAt: now })
    .where(
      and(
        eq(answerCache.scopeKey, keys.scopeKey),
        eq(answerCache.questionHash, keys.questionHash),
        gt(answerCache.expiresAt, now),
      ),
    )
    .returning(entryColumns);
}

export interface SemanticQueryInput {
  scopeKey: string;
  vector: readonly number[];
  now: Date;
  /** `1 - SEMANTIC_CACHE_THRESHOLD`: the floor is the whole decision. */
  maxDistance: number;
  limit: number;
}

/**
 * The semantic tier: nearest stored questions *inside the same scope*. Scope
 * is a filter in the query, not a check afterwards, so a near miss on the
 * vector can never cross from one tender, category or language to another.
 */
export function semanticCandidatesQuery(db: Executor, input: SemanticQueryInput) {
  const nearest = db
    .select({
      id: answerCache.id,
      distance: cosineDistance(answerCache.embedding, input.vector).as('distance'),
    })
    .from(answerCache)
    .where(and(eq(answerCache.scopeKey, input.scopeKey), gt(answerCache.expiresAt, input.now)))
    .orderBy(sql`${sql.identifier('distance')}`)
    .limit(input.limit)
    .as('nearest');
  return db
    .select({ ...entryColumns, distance: nearest.distance })
    .from(nearest)
    .innerJoin(answerCache, eq(answerCache.id, nearest.id))
    .where(lte(nearest.distance, input.maxDistance))
    .orderBy(asc(nearest.distance), asc(answerCache.id));
}

export function countHitQuery(db: Executor, id: string, now: Date) {
  return db
    .update(answerCache)
    .set({ hitCount: sql`${answerCache.hitCount} + 1`, lastHitAt: now })
    .where(eq(answerCache.id, id));
}

export type AnswerCacheRow = typeof answerCache.$inferInsert;

/** The same question in the same scope overwrites its entry rather than accumulating near-duplicates. */
export function upsertEntryQuery(db: Executor, row: AnswerCacheRow) {
  return db
    .insert(answerCache)
    .values(row)
    .onConflictDoUpdate({
      target: [answerCache.scopeKey, answerCache.questionHash],
      set: {
        questionNormalized: excluded(answerCache.questionNormalized),
        locale: excluded(answerCache.locale),
        embedding: excluded(answerCache.embedding),
        answer: excluded(answerCache.answer),
        model: excluded(answerCache.model),
        createdAt: excluded(answerCache.createdAt),
        expiresAt: excluded(answerCache.expiresAt),
        hitCount: 0,
        lastHitAt: null,
      },
    });
}

export function deleteExpiredQuery(db: Executor, now: Date) {
  return db
    .delete(answerCache)
    .where(lte(answerCache.expiresAt, now))
    .returning({ id: answerCache.id });
}

/**
 * Keeps the newest `maxEntries`. The table is filled from a public endpoint,
 * and "keep everything" is not a decision anyone makes deliberately.
 */
export function pruneQuery(db: Executor, maxEntries: number) {
  const surplus = db
    .select({ id: answerCache.id })
    .from(answerCache)
    .orderBy(desc(answerCache.createdAt), desc(answerCache.id))
    .offset(maxEntries);
  return db
    .delete(answerCache)
    .where(inArray(answerCache.id, surplus))
    .returning({ id: answerCache.id });
}

export function forgetQuery(db: Executor, id: string) {
  return db.delete(answerCache).where(eq(answerCache.id, id));
}

export function clearQuery(db: Executor) {
  return db.delete(answerCache).returning({ id: answerCache.id });
}
