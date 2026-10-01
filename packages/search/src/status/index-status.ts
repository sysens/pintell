import type { IndexStatusReport } from '@pintell/contracts';
import {
  chunks,
  documentTexts,
  EMBEDDING_DIMENSIONS,
  type Executor,
  indexedSources,
  notices,
} from '@pintell/db';
import { count, desc, eq, sql } from 'drizzle-orm';

import { INDEX_PIPELINE_VERSION } from '../indexing/source.js';

/** Failures listed on the console, newest first. */
export const INDEX_FAILURES_SHOWN = 20;

export interface CurrentIndexing {
  embedModel: string;
  pipelineVersion: number;
}

export function chunkTotalsQuery(db: Executor) {
  return db.select({ total: count(), embedded: count(chunks.embedding) }).from(chunks);
}

export function chunksBySourceTypeQuery(db: Executor) {
  return db
    .select({ value: chunks.sourceType, count: count() })
    .from(chunks)
    .groupBy(chunks.sourceType)
    .orderBy(chunks.sourceType);
}

export function sourcesByStatusQuery(db: Executor) {
  return db
    .select({ value: indexedSources.status, count: count() })
    .from(indexedSources)
    .groupBy(indexedSources.status)
    .orderBy(indexedSources.status);
}

/**
 * One pass over the bookkeeping. A source counts as indexed only when its
 * vectors are from the current model and pipeline (an `empty` source has no
 * vectors, so only its pipeline matters); `stale` counts the chunks still
 * served from an older one, which the sweep re-embeds in the background.
 */
export function sourceSummaryQuery(db: Executor, current: CurrentIndexing) {
  const currentVectors = sql`${indexedSources.status} <> 'failed' and ${indexedSources.pipelineVersion} = ${current.pipelineVersion} and (${indexedSources.status} = 'empty' or ${indexedSources.embedModel} = ${current.embedModel})`;
  return db
    .select({
      staleChunks:
        sql<number>`coalesce(sum(${indexedSources.chunkCount}) filter (where ${indexedSources.status} = 'indexed' and (${indexedSources.pipelineVersion} <> ${current.pipelineVersion} or ${indexedSources.embedModel} is distinct from ${current.embedModel})), 0)`.mapWith(
          Number,
        ),
      noticesIndexed:
        sql<number>`count(*) filter (where ${indexedSources.kind} <> 'document' and ${currentVectors})`.mapWith(
          Number,
        ),
      documentsIndexed:
        sql<number>`count(*) filter (where ${indexedSources.kind} = 'document' and ${currentVectors})`.mapWith(
          Number,
        ),
      lastIndexedAt: sql<Date | null>`max(${indexedSources.indexedAt})`.mapWith(
        indexedSources.indexedAt,
      ),
    })
    .from(indexedSources);
}

/** Sources worth indexing at all: notices with a body, documents with text. */
export function archiveTotalsQueries(db: Executor) {
  return {
    notices: db
      .select({ total: count() })
      .from(notices)
      .where(sql`coalesce(${notices.bodyHtml}, '') <> ''`),
    documents: db
      .select({ total: count() })
      .from(documentTexts)
      .where(sql`octet_length(${documentTexts.text}) > 0`),
  };
}

export function recentFailuresQuery(db: Executor, limit: number) {
  return db
    .select({
      kind: indexedSources.kind,
      sourceKey: indexedSources.sourceKey,
      noticeId: indexedSources.noticeId,
      documentId: indexedSources.documentId,
      error: indexedSources.error,
      indexedAt: indexedSources.indexedAt,
    })
    .from(indexedSources)
    .where(eq(indexedSources.status, 'failed'))
    .orderBy(desc(indexedSources.indexedAt))
    .limit(limit);
}

export interface IndexStatusInput {
  /** Whether embeddings can run in this deployment (switch on, key present). */
  enabled: boolean;
  embedModel: string;
  pipelineVersion?: number;
  failureLimit?: number;
}

/**
 * The retrieval index as PostgreSQL reports it (parity L-49), in the console
 * contract's shape. Every number is read live: the page is opened by someone
 * wondering whether something is wrong, and a cached answer to that is worse
 * than none. Rows and vectors live in one table now, so "rows vs vectors" is
 * `total` against `embedded` rather than two systems that can disagree.
 */
export class IndexStatus {
  constructor(
    private readonly db: Executor,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async report(input: IndexStatusInput): Promise<IndexStatusReport> {
    const current = {
      embedModel: input.embedModel,
      pipelineVersion: input.pipelineVersion ?? INDEX_PIPELINE_VERSION,
    };
    const archive = archiveTotalsQueries(this.db);
    const [totals, byType, byStatus, summary, noticeTotals, documentTotals, failures] =
      await Promise.all([
        chunkTotalsQuery(this.db),
        chunksBySourceTypeQuery(this.db),
        sourcesByStatusQuery(this.db),
        sourceSummaryQuery(this.db, current),
        archive.notices,
        archive.documents,
        recentFailuresQuery(this.db, input.failureLimit ?? INDEX_FAILURES_SHOWN),
      ]);
    const lastIndexedAt = summary[0]?.lastIndexedAt ?? null;
    return {
      checkedAt: this.now().toISOString(),
      enabled: input.enabled,
      embedModel: current.embedModel,
      dimensions: EMBEDDING_DIMENSIONS,
      pipelineVersion: current.pipelineVersion,
      chunks: {
        total: totals[0]?.total ?? 0,
        embedded: totals[0]?.embedded ?? 0,
        stale: summary[0]?.staleChunks ?? 0,
      },
      sourcesByStatus: byStatus.map((row) => ({ value: row.value, count: row.count, label: null })),
      chunksBySourceType: byType.map((row) => ({
        value: row.value,
        count: row.count,
        label: null,
      })),
      archive: {
        noticesTotal: noticeTotals[0]?.total ?? 0,
        noticesIndexed: summary[0]?.noticesIndexed ?? 0,
        documentsTotal: documentTotals[0]?.total ?? 0,
        documentsIndexed: summary[0]?.documentsIndexed ?? 0,
      },
      failed: failures.map((row) => ({
        sourceType: row.kind,
        sourceId: row.documentId ?? row.noticeId ?? row.sourceKey,
        error: row.error,
        updatedAt: row.indexedAt.toISOString(),
      })),
      lastIndexedAt: lastIndexedAt === null ? null : lastIndexedAt.toISOString(),
    };
  }
}
