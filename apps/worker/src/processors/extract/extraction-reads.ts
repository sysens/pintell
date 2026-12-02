import { MIN_USEFUL_CHARS, type VocabularyEntry } from '@pintell/ai/extraction';
import type { DocumentKind } from '@pintell/contracts';
import { type Executor, latestUsableDocumentArrivals, publicExtractionRuns } from '@pintell/db';
import {
  documents,
  documentTexts,
  expertTypes,
  extractionRuns,
  isOpenOpportunity,
  noticeDocuments,
  noticeListOrder,
  notices,
  requirementKeys,
} from '@pintell/db/schema';
import { layerLabel, type RunRecord } from '@pintell/domain/compliance';
import { and, arrayOverlaps, asc, eq, gte, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';

import {
  type CandidateQuery,
  type ExtractionNotice,
  isUsableDocument,
  type LinkedDocument,
  type ReadCandidate,
  type UploadedDocument,
} from './extraction-store.js';

/** documents.id is a UUID; anything else cannot name a row and must not reach the query. */
export const documentIdSchema = z.uuid();

export async function noticeRow(db: Executor, noticeId: string): Promise<ExtractionNotice | null> {
  const [row] = await db
    .select({
      id: notices.id,
      noticeType: notices.noticeType,
      noticeDate: notices.noticeDate,
      bodyHtml: notices.bodyHtml,
      deadlineAt: notices.deadlineAt,
    })
    .from(notices)
    .where(eq(notices.id, noticeId));
  return row ?? null;
}

/** The link's own kind when the notice named one, else the document's most specific kind. */
export function kindOf(linkKind: DocumentKind, documentKind: DocumentKind): DocumentKind {
  return linkKind === 'other' ? documentKind : linkKind;
}

async function textsOf(db: Executor, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({ documentId: documentTexts.documentId, text: documentTexts.text })
    .from(documentTexts)
    .where(inArray(documentTexts.documentId, [...ids]));
  return new Map(rows.map((row) => [row.documentId, row.text]));
}

/**
 * The public documents linked to the notice — mirrored by URL or captured in
 * the bank's session; texts are loaded only for usable ones.
 */
export async function linkedDocumentRows(
  db: Executor,
  noticeId: string,
  withText: boolean,
): Promise<LinkedDocument[]> {
  const rows = await db
    .select({
      id: documents.id,
      documentKind: documents.kind,
      linkKind: noticeDocuments.kind,
      url: documents.url,
      status: documents.status,
      textChars: documents.textChars,
      fetchedAt: documents.fetchedAt,
      linkedAt: noticeDocuments.discoveredAt,
      title: documents.title,
      filename: documents.filename,
    })
    .from(noticeDocuments)
    .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
    .where(and(eq(noticeDocuments.noticeId, noticeId), isNull(documents.ownerOrganizationId)))
    .orderBy(asc(documents.id));
  const texts = withText
    ? await textsOf(
        db,
        rows.filter((row) => isUsableDocument(row)).map((row) => row.id),
      )
    : new Map<string, string>();
  return rows.map((row) => ({
    id: row.id,
    kind: kindOf(row.linkKind, row.documentKind),
    url: row.url,
    status: row.status,
    textChars: row.textChars,
    fetchedAt: row.fetchedAt,
    linkedAt: row.linkedAt,
    names: [row.title, row.filename],
    text: texts.get(row.id) ?? null,
  }));
}

export async function publicRunRows(
  db: Executor,
  noticeIds: readonly string[],
): Promise<Map<string, RunRecord[]>> {
  const byNotice = new Map<string, RunRecord[]>();
  if (noticeIds.length === 0) {
    return byNotice;
  }
  // A summary call is recorded for its cost; it never read the notice's criteria.
  for (const row of await publicExtractionRuns(db, noticeIds)) {
    const runs = byNotice.get(row.noticeId) ?? [];
    runs.push({
      layers: layerLabel(row.layers),
      status: row.status,
      createdAt: row.createdAt,
      failedLayers: row.failedLayers,
    });
    byNotice.set(row.noticeId, runs);
  }
  return byNotice;
}

/** Role slugs in the taxonomy's own order; families (no parent) are not roles. */
export async function roleSlugRows(db: Executor): Promise<string[]> {
  const rows = await db
    .select({ slug: expertTypes.slug })
    .from(expertTypes)
    .where(isNotNull(expertTypes.parentSlug))
    .orderBy(asc(expertTypes.position), asc(expertTypes.slug));
  return rows.map((row) => row.slug);
}

/** Active vocabulary keys; a deactivated key is left out, so it is never offered again. */
export function activeKeyRows(db: Executor): Promise<VocabularyEntry[]> {
  return db
    .select({
      key: requirementKeys.key,
      labelEn: requirementKeys.labelEn,
      description: requirementKeys.description,
    })
    .from(requirementKeys)
    .where(eq(requirementKeys.active, true))
    .orderBy(asc(requirementKeys.key));
}

/**
 * Open focus opportunities, newest first, with their public runs and when
 * their newest usable public document reached them (fetched and linked) — the inputs of
 * `pendingDecision`, read in three queries for the whole batch.
 */
export async function readCandidateRows(
  db: Executor,
  query: CandidateQuery,
): Promise<ReadCandidate[]> {
  const open = await db
    .select({ id: notices.id })
    .from(notices)
    .where(and(isOpenOpportunity(query.now), arrayOverlaps(notices.countries, [...query.members])))
    .orderBy(...noticeListOrder())
    .limit(query.limit);
  const ids = open.map((row) => row.id);
  if (ids.length === 0) {
    return [];
  }
  const runs = await publicRunRows(db, ids);
  const arrived = await latestUsableDocumentArrivals(db, ids, MIN_USEFUL_CHARS);
  return ids.map((noticeId) => ({
    noticeId,
    runs: runs.get(noticeId) ?? [],
    latestDocumentAt: arrived.get(noticeId) ?? null,
  }));
}

export async function uploadRow(
  db: Executor,
  documentId: string,
): Promise<UploadedDocument | null> {
  if (!documentIdSchema.safeParse(documentId).success) {
    return null;
  }
  const [row] = await db
    .select({
      id: documents.id,
      origin: documents.origin,
      ownerOrganizationId: documents.ownerOrganizationId,
      uploadedByUserId: documents.uploadedByUserId,
      kind: documents.kind,
      status: documents.status,
      filename: documents.filename,
      fetchedAt: documents.fetchedAt,
      text: documentTexts.text,
    })
    .from(documents)
    .leftJoin(documentTexts, eq(documentTexts.documentId, documents.id))
    .where(eq(documents.id, documentId));
  return row ?? null;
}

export async function uploadReadSinceRow(
  db: Executor,
  documentId: string,
  since: Date,
): Promise<boolean> {
  const [row] = await db
    .select({ one: sql<number>`1` })
    .from(extractionRuns)
    .where(
      and(
        eq(extractionRuns.documentId, documentId),
        inArray(extractionRuns.status, ['ok', 'degraded']),
        gte(extractionRuns.createdAt, since),
      ),
    )
    .limit(1);
  return row !== undefined;
}
