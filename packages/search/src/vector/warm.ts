import { answerCache, chunks, type Executor } from '@pintell/db';
import { isNotNull, sql } from 'drizzle-orm';

import { cosineDistance } from './pgvector.js';

export type WarmedIndex =
  | 'chunks_embedding_hnsw_idx'
  | 'chunks_award_embedding_hnsw_idx'
  | 'answer_cache_embedding_hnsw_idx';

/**
 * Walks each HNSW graph once so its pages are resident when a reader arrives.
 *
 * Measured on the legacy deployment: the first vector query after an idle
 * spell took 2.1 s and every one after it 32 ms (D63) — nothing was wrong
 * except that the kernel had reclaimed the pages backing the graph. The same
 * holds for an HNSW index in PostgreSQL's buffers. A few nearest-neighbour
 * queries with a stored vector touch the upper layers every search passes
 * through, cost no embedding call, and keep the first click of the day at
 * warm latency. The worker runs it on a short schedule (legacy: every five
 * minutes); an index with no vectors yet is skipped and reported as such.
 */
export async function warmVectorIndexes(db: Executor): Promise<WarmedIndex[]> {
  const warmed: WarmedIndex[] = [];
  const [probe] = await db
    .select({ embedding: chunks.embedding })
    .from(chunks)
    .where(isNotNull(chunks.embedding))
    .limit(1);
  if (probe !== undefined && probe.embedding !== null) {
    const distance = cosineDistance(chunks.embedding, probe.embedding);
    await db
      .select({ id: chunks.id })
      .from(chunks)
      .where(isNotNull(chunks.embedding))
      .orderBy(distance)
      .limit(10);
    warmed.push('chunks_embedding_hnsw_idx');
    // The literal predicate is what selects the partial index over award chunks.
    await db
      .select({ id: chunks.id })
      .from(chunks)
      .where(sql`${chunks.isAward} and ${chunks.embedding} is not null`)
      .orderBy(distance)
      .limit(10);
    warmed.push('chunks_award_embedding_hnsw_idx');
  }
  const [cached] = await db.select({ embedding: answerCache.embedding }).from(answerCache).limit(1);
  if (cached !== undefined) {
    await db
      .select({ id: answerCache.id })
      .from(answerCache)
      .orderBy(cosineDistance(answerCache.embedding, cached.embedding))
      .limit(1);
    warmed.push('answer_cache_embedding_hnsw_idx');
  }
  return warmed;
}
