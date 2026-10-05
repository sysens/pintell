import type { ExtractionLayer, ExtractionRunStatus } from '@pintell/contracts';
import { and, eq, gte, inArray, isNull, max } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { extractionRuns } from '../schema/compliance-runs.js';
import { documents, noticeDocuments } from '../schema/documents.js';

/**
 * The two inputs of "has this tender been read?" (`pendingDecision`), read the
 * same way by the worker that reads tenders and the API that offers the read,
 * so the page never shows a request as queued that the worker then skips.
 */

export interface StoredExtractionRun {
  readonly noticeId: string;
  readonly layers: readonly ExtractionLayer[];
  readonly status: ExtractionRunStatus;
  readonly createdAt: Date;
}

/** Public extraction runs of the notices, any status; uploads and summary calls are not reads. */
export function publicExtractionRuns(
  db: Executor,
  noticeIds: readonly string[],
): Promise<StoredExtractionRun[]> {
  if (noticeIds.length === 0) {
    return Promise.resolve([]);
  }
  return db
    .select({
      noticeId: extractionRuns.noticeId,
      layers: extractionRuns.layers,
      status: extractionRuns.status,
      createdAt: extractionRuns.createdAt,
    })
    .from(extractionRuns)
    .where(
      and(
        inArray(extractionRuns.noticeId, [...noticeIds]),
        isNull(extractionRuns.ownerOrganizationId),
        eq(extractionRuns.purpose, 'extraction'),
      ),
    );
}

/**
 * When each notice's newest usable public document was fetched: fetched, with
 * at least `minChars` of text (the harvester's own verdict). Notices without
 * one are absent.
 */
export async function latestUsableDocumentFetches(
  db: Executor,
  noticeIds: readonly string[],
  minChars: number,
): Promise<Map<string, Date>> {
  if (noticeIds.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({ noticeId: noticeDocuments.noticeId, fetchedAt: max(documents.fetchedAt) })
    .from(noticeDocuments)
    .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
    .where(
      and(
        inArray(noticeDocuments.noticeId, [...noticeIds]),
        isNull(documents.ownerOrganizationId),
        eq(documents.status, 'fetched'),
        gte(documents.textChars, minChars),
      ),
    )
    .groupBy(noticeDocuments.noticeId);
  const fetched = new Map<string, Date>();
  for (const row of rows) {
    if (row.fetchedAt !== null) {
      fetched.set(row.noticeId, row.fetchedAt);
    }
  }
  return fetched;
}
