import {
  chunks,
  contractAwards,
  type Executor,
  indexedSources,
  notices,
  similarAwards,
} from '@pintell/db';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  isNotNull,
  isNull,
  lte,
  ne,
  notExists,
  or,
  sql,
} from 'drizzle-orm';

import { winnerNamed } from '../indexing/statements.js';
import { awardPredicate } from '../retrieval/filters.js';
import { cosineDistance } from '../vector/pgvector.js';
import type { NeighbourScope } from './neighbours.js';

export function neighbourNoticeQuery(db: Executor, noticeId: string) {
  return db
    .select({
      title: notices.title,
      projectName: notices.projectName,
      category: notices.category,
      subcategory: notices.subcategory,
    })
    .from(notices)
    .where(eq(notices.id, noticeId))
    .limit(1);
}

/** The first passages of the notice body, in order, with their stored vectors. */
export function candidatePassagesQuery(db: Executor, noticeId: string, limit: number) {
  return db
    .select({ chunkId: chunks.id, content: chunks.text, embedding: chunks.embedding })
    .from(chunks)
    .where(
      and(
        eq(chunks.noticeId, noticeId),
        isNull(chunks.documentId),
        isNull(chunks.ownerOrganizationId),
        isNotNull(chunks.embedding),
      ),
    )
    .orderBy(asc(chunks.ordinal))
    .limit(limit);
}

export interface DuplicateCountInput {
  vector: readonly number[];
  noticeId: string;
  scan: number;
  maxDistance: number;
}

/**
 * How many *other* notices (or documents without one) hold a near-duplicate of
 * a passage, among its `scan` nearest public neighbours. Counted per source,
 * not per chunk: a document repeating its own header on every page would
 * otherwise look like the most common text in the archive. Measured against
 * the whole corpus, never awards alone — counting among awards would call a
 * boilerplate paragraph rare because it is rare in one genre.
 */
export function duplicateCountQuery(db: Executor, input: DuplicateCountInput) {
  const near = db
    .select({
      source: sql<string>`coalesce(${chunks.noticeId}, ${chunks.documentId}::text)`.as('source'),
      distance: cosineDistance(chunks.embedding, input.vector).as('distance'),
    })
    .from(chunks)
    .where(
      and(
        isNotNull(chunks.embedding),
        isNull(chunks.ownerOrganizationId),
        sql`${chunks.noticeId} is distinct from ${input.noticeId}`,
      ),
    )
    .orderBy(sql`${sql.identifier('distance')}`)
    .limit(input.scan)
    .as('near');
  return db
    .select({ duplicates: sql<number>`count(distinct ${near.source})`.mapWith(Number) })
    .from(near)
    .where(lte(near.distance, input.maxDistance));
}

export interface NeighbourQueryInput {
  vector: readonly number[];
  noticeId: string;
  scope: NeighbourScope;
  scan: number;
  maxDistance: number;
}

/**
 * Nearest award chunks of other notices in the same direction. The award
 * filter sits inside the index scan (the partial HNSW index over award
 * chunks), because genre beats topic in embedding space: an award is a table
 * of bid prices, an open tender is prose about the work, and from a consulting
 * REOI the 426 nearest neighbours were all other opportunity notices, out of
 * an archive holding 13,255 awards (legacy D48). No post-filter reaches them —
 * they are not ranked low, they are ranked elsewhere.
 */
export function neighbourQuery(db: Executor, input: NeighbourQueryInput) {
  const nearest = db
    .select({
      id: chunks.id,
      distance: cosineDistance(chunks.embedding, input.vector).as('distance'),
    })
    .from(chunks)
    .where(
      and(
        awardPredicate(true),
        isNotNull(chunks.embedding),
        isNull(chunks.ownerOrganizationId),
        isNotNull(chunks.noticeId),
        ne(chunks.noticeId, input.noticeId),
        eq(chunks.category, input.scope.category),
        input.scope.subcategory === null
          ? undefined
          : eq(chunks.subcategory, input.scope.subcategory),
      ),
    )
    .orderBy(sql`${sql.identifier('distance')}`)
    .limit(input.scan)
    .as('nearest');
  return db
    .select({
      chunkId: chunks.id,
      awardNoticeId: chunks.noticeId,
      passage: chunks.text,
      distance: nearest.distance,
    })
    .from(nearest)
    .innerJoin(chunks, eq(chunks.id, nearest.id))
    .where(lte(nearest.distance, input.maxDistance))
    .orderBy(asc(nearest.distance), asc(chunks.id));
}

export function deleteNeighboursQuery(db: Executor, noticeId: string) {
  return db.delete(similarAwards).where(eq(similarAwards.noticeId, noticeId));
}

export type SimilarAwardRow = typeof similarAwards.$inferInsert;

export function insertNeighboursQuery(db: Executor, rows: readonly SimilarAwardRow[]) {
  return db.insert(similarAwards).values([...rows]);
}

/**
 * Stored neighbours joined to their awards at read time: whether a neighbour
 * has a named winner is a fact a re-parse can change, so it is never cached
 * with the neighbour — a winner appearing shows up with nothing recomputed.
 */
export function storedNeighboursQuery(db: Executor, noticeId: string, algoVersion: number) {
  return db
    .select({
      awardNoticeId: similarAwards.awardNoticeId,
      score: similarAwards.score,
      passage: similarAwards.passage,
      chunkId: similarAwards.chunkId,
      computedAt: similarAwards.computedAt,
      winnerKey: sql<
        string | null
      >`coalesce(${contractAwards.supplierNameKey}, lower(btrim(${contractAwards.supplierName})))`,
    })
    .from(similarAwards)
    .innerJoin(contractAwards, eq(contractAwards.noticeId, similarAwards.awardNoticeId))
    .where(
      and(
        eq(similarAwards.noticeId, noticeId),
        eq(similarAwards.algoVersion, algoVersion),
        winnerNamed(),
      ),
    )
    .orderBy(desc(similarAwards.score), asc(similarAwards.awardNoticeId));
}

export interface PendingNeighboursInput {
  algoVersion: number;
  limit: number;
  /** Also recompute rows older than this: a new award can be a better neighbour of an old notice. */
  staleBefore?: Date;
}

/**
 * Indexed notices without current neighbours, most recently indexed first.
 * The classification test mirrors `neighbourEligibility`, so a notice that can
 * never have neighbours is not listed on every sweep.
 */
export function pendingNeighboursQuery(db: Executor, input: PendingNeighboursInput) {
  const current = db
    .select({ one: sql`1` })
    .from(similarAwards)
    .where(
      and(
        eq(similarAwards.noticeId, notices.id),
        eq(similarAwards.algoVersion, input.algoVersion),
        input.staleBefore === undefined
          ? undefined
          : gte(similarAwards.computedAt, input.staleBefore),
      ),
    );
  return db
    .select({ noticeId: notices.id })
    .from(notices)
    .innerJoin(indexedSources, eq(indexedSources.sourceKey, sql`'notice:' || ${notices.id}`))
    .where(
      and(
        eq(indexedSources.status, 'indexed'),
        ne(notices.category, 'unknown'),
        or(
          ne(notices.category, 'consulting'),
          and(isNotNull(notices.subcategory), ne(notices.subcategory, 'other')),
        ),
        notExists(current),
      ),
    )
    .orderBy(desc(indexedSources.indexedAt), desc(notices.id))
    .limit(input.limit);
}
