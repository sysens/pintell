import {
  chunks,
  contractAwards,
  excluded,
  type Executor,
  indexedSources,
  notices,
} from '@pintell/db';
import { type AnyColumn, and, eq, gte, inArray, isNull, type SQL, sql } from 'drizzle-orm';

import type { ChunkInsert } from './rows.js';
import type { SourceScope } from './source.js';

/**
 * Whether a notice is an award with a named winner — what "award" means for
 * the similar-awards panel ("who won work like this"). An anonymised
 * individual consultant is not a company and never reaches `supplier_name`
 * (legacy D42a), so a winner's name is the whole test.
 */
export function hasNamedWinner(noticeId: AnyColumn): SQL<boolean> {
  return sql<boolean>`exists (select 1 from ${contractAwards} where ${contractAwards.noticeId} = ${noticeId} and ${winnerNamed()})`;
}

/** The winner's name holds a visible character; `isWinnerName` is the same rule in TypeScript. */
export function winnerNamed(): SQL {
  return sql`${contractAwards.supplierName} ~ '\\S'`;
}

export function isWinnerName(name: string | null): boolean {
  return name !== null && /\S/.test(name);
}

export function recordedSourceQuery(db: Executor, sourceKey: string) {
  return db
    .select({
      contentHash: indexedSources.contentHash,
      status: indexedSources.status,
      embedModel: indexedSources.embedModel,
      pipelineVersion: indexedSources.pipelineVersion,
      chunkCount: indexedSources.chunkCount,
    })
    .from(indexedSources)
    .where(eq(indexedSources.sourceKey, sourceKey))
    .limit(1);
}

/**
 * The classification and award winner a notice's chunks carry. A join, not
 * `hasNamedWinner` in the select list: drizzle prints a single-table select
 * list's columns unqualified, and an unqualified correlation inside a
 * subquery binds to the inner table first. `contract_awards` is keyed by
 * notice, so the join adds at most one row.
 */
export function noticePayloadQuery(db: Executor, noticeId: string) {
  return db
    .select({
      category: notices.category,
      subcategory: notices.subcategory,
      winner: contractAwards.supplierName,
    })
    .from(notices)
    .leftJoin(contractAwards, eq(contractAwards.noticeId, notices.id))
    .where(eq(notices.id, noticeId))
    .limit(1);
}

/** The rows a source owns (see `SourceScope`). */
export function sourceChunks(scope: SourceScope): SQL {
  if (scope.kind === 'document') {
    return eq(chunks.documentId, scope.documentId);
  }
  return sql`${chunks.noticeId} = ${scope.noticeId} and ${chunks.documentId} is null`;
}

/**
 * Upsert over deterministic ids: re-indexing a source rewrites its own rows,
 * so running a job twice costs time and nothing else.
 */
export function upsertChunks(db: Executor, rows: readonly ChunkInsert[]) {
  return db
    .insert(chunks)
    .values([...rows])
    .onConflictDoUpdate({
      target: chunks.id,
      set: {
        sourceType: excluded(chunks.sourceType),
        noticeId: excluded(chunks.noticeId),
        documentId: excluded(chunks.documentId),
        ownerOrganizationId: excluded(chunks.ownerOrganizationId),
        ordinal: excluded(chunks.ordinal),
        page: excluded(chunks.page),
        charStart: excluded(chunks.charStart),
        charEnd: excluded(chunks.charEnd),
        headingPath: excluded(chunks.headingPath),
        text: excluded(chunks.text),
        embedding: excluded(chunks.embedding),
        isAward: excluded(chunks.isAward),
        category: excluded(chunks.category),
        subcategory: excluded(chunks.subcategory),
      },
    });
}

/**
 * Removes a source's rows from `ordinal` on. After a re-index with fewer
 * chunks the surplus would otherwise keep matching searches while pointing at
 * offsets that no longer exist — worst for a notice whose body became a
 * one-line cancellation and kept serving every passage of the tender it no
 * longer describes. `fromOrdinal = 0` clears the source.
 */
export function deleteChunksFrom(db: Executor, scope: SourceScope, fromOrdinal: number) {
  return db
    .delete(chunks)
    .where(and(sourceChunks(scope), gte(chunks.ordinal, fromOrdinal)))
    .returning({ id: chunks.id });
}

export type IndexedSourceRow = typeof indexedSources.$inferInsert;

export function recordSource(db: Executor, row: IndexedSourceRow) {
  return db
    .insert(indexedSources)
    .values(row)
    .onConflictDoUpdate({
      target: indexedSources.sourceKey,
      set: {
        kind: excluded(indexedSources.kind),
        noticeId: excluded(indexedSources.noticeId),
        documentId: excluded(indexedSources.documentId),
        contentHash: excluded(indexedSources.contentHash),
        chunkCount: excluded(indexedSources.chunkCount),
        status: excluded(indexedSources.status),
        embedModel: excluded(indexedSources.embedModel),
        pipelineVersion: excluded(indexedSources.pipelineVersion),
        error: excluded(indexedSources.error),
        indexedAt: excluded(indexedSources.indexedAt),
      },
    });
}

/** Marks a source as checked and still current, so the pending sweep stops listing it. */
export function touchSource(db: Executor, sourceKey: string, at: Date) {
  return db
    .update(indexedSources)
    .set({ indexedAt: at })
    .where(eq(indexedSources.sourceKey, sourceKey));
}

/**
 * Re-derives `is_award` for the public chunks of these notices. A notice
 * becomes an award when an award parse gives it a winner — a database event
 * the index cannot see, so the enrich step calls this after every (re)parse.
 * Only rows whose flag actually changes are written: the flag is part of the
 * partial HNSW index's predicate, so every rewritten row is a new index entry.
 */
export function awardFlagUpdate(db: Executor, noticeIds: readonly string[]) {
  const flag = hasNamedWinner(chunks.noticeId);
  return db
    .update(chunks)
    .set({ isAward: flag })
    .where(
      and(
        inArray(chunks.noticeId, [...noticeIds]),
        isNull(chunks.ownerOrganizationId),
        sql`${chunks.isAward} is distinct from ${flag}`,
      ),
    )
    .returning({ id: chunks.id });
}

/**
 * Copies a notice's (re)classification onto its chunks, so category filters
 * inside the index scan follow the classifier without re-embedding anything.
 * Unchanged rows are left alone for the same reason as above.
 */
export function classificationUpdate(db: Executor, noticeIds: readonly string[]) {
  return db
    .update(chunks)
    .set({ category: sql`${notices.category}`, subcategory: sql`${notices.subcategory}` })
    .from(notices)
    .where(
      and(
        eq(notices.id, chunks.noticeId),
        inArray(chunks.noticeId, [...noticeIds]),
        sql`(${chunks.category}, ${chunks.subcategory}) is distinct from (${notices.category}, ${notices.subcategory})`,
      ),
    )
    .returning({ id: chunks.id });
}
