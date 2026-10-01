import { documentTexts, type Executor, indexedSources, notices } from '@pintell/db';
import { and, desc, eq, isNull, lt, ne, or, type SQL, sql } from 'drizzle-orm';

import { INDEX_PIPELINE_VERSION } from './source.js';

export interface PendingOptions {
  /** The embedder's model: sources embedded by another are stale. */
  embedModel: string;
  limit: number;
  pipelineVersion?: number;
}

/**
 * Bookkeeping that no longer vouches for the source: missing, failed, from an
 * older pipeline, embedded by another model, or older than the source's last
 * change. The last test is a cheap "may have changed": the worker hashes the
 * canonical text and the indexer skips (and re-marks) what did not. Shared with
 * the operator re-index, so a scoped re-index and the sweep always agree.
 */
export function staleIndexCondition(
  options: Pick<PendingOptions, 'embedModel' | 'pipelineVersion'>,
  changedAt: SQL,
): SQL | undefined {
  const version = options.pipelineVersion ?? INDEX_PIPELINE_VERSION;
  return or(
    isNull(indexedSources.sourceKey),
    eq(indexedSources.status, 'failed'),
    ne(indexedSources.pipelineVersion, version),
    and(
      eq(indexedSources.status, 'indexed'),
      sql`${indexedSources.embedModel} is distinct from ${options.embedModel}`,
    ),
    lt(indexedSources.indexedAt, changedAt),
  );
}

function checkLimit(limit: number): void {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`limit must be a positive integer, got ${String(limit)}`);
  }
}

/**
 * Notices with a body whose index entry is missing or stale, never-indexed
 * first, then most recently changed — so a sweep that stops early has covered
 * what readers are most likely to open.
 */
export function pendingNoticesQuery(db: Executor, options: PendingOptions) {
  checkLimit(options.limit);
  return db
    .select({ noticeId: notices.id })
    .from(notices)
    .leftJoin(indexedSources, eq(indexedSources.sourceKey, sql`'notice:' || ${notices.id}`))
    .where(
      and(
        sql`coalesce(${notices.bodyHtml}, '') <> ''`,
        staleIndexCondition(options, sql`${notices.updatedAt}`),
      ),
    )
    .orderBy(
      sql`${indexedSources.sourceKey} is null desc`,
      desc(notices.updatedAt),
      desc(notices.id),
    )
    .limit(options.limit);
}

/**
 * Documents with extracted text whose index entry is missing or stale —
 * mirrored and uploaded alike (an upload's owner travels with its chunks).
 */
export function pendingDocumentsQuery(db: Executor, options: PendingOptions) {
  checkLimit(options.limit);
  return db
    .select({ documentId: documentTexts.documentId })
    .from(documentTexts)
    .leftJoin(
      indexedSources,
      eq(indexedSources.sourceKey, sql`'document:' || ${documentTexts.documentId}::text`),
    )
    .where(
      and(
        // octet_length reads the stored size; it never decompresses the text.
        sql`octet_length(${documentTexts.text}) > 0`,
        staleIndexCondition(options, sql`${documentTexts.extractedAt}`),
      ),
    )
    .orderBy(
      sql`${indexedSources.sourceKey} is null desc`,
      desc(documentTexts.extractedAt),
      desc(documentTexts.documentId),
    )
    .limit(options.limit);
}

export interface PendingSources {
  noticeIds: string[];
  documentIds: string[];
}

/** What the `index-pending` sweep should enqueue next. */
export async function pendingSources(
  db: Executor,
  options: PendingOptions,
): Promise<PendingSources> {
  const [noticeRows, documentRows] = await Promise.all([
    pendingNoticesQuery(db, options),
    pendingDocumentsQuery(db, options),
  ]);
  return {
    noticeIds: noticeRows.map((row) => row.noticeId),
    documentIds: documentRows.map((row) => row.documentId),
  };
}
