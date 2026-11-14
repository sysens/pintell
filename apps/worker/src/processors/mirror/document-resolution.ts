import type { Executor } from '@pintell/db';
import { documents, documentTexts } from '@pintell/db/schema';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import type { DocumentMatch, DocumentRef, LocalDocument, ResolvedDocument } from './store.js';

const PUBLIC = isNull(documents.ownerOrganizationId);
const DOCUMENT_COLUMNS = {
  id: documents.id,
  ifiId: documents.ifiId,
  url: documents.url,
  urlHash: documents.urlHash,
  sha256: documents.sha256,
  storageKey: documents.storageKey,
  status: documents.status,
  kind: documents.kind,
  textChars: documents.textChars,
  hasText: sql<boolean>`exists (select 1 from ${documentTexts} where ${documentTexts.documentId} = ${documents.id})`,
};

function local(row: LocalDocument): LocalDocument {
  return {
    id: row.id,
    ifiId: row.ifiId,
    url: row.url,
    sha256: row.sha256,
    storageKey: row.storageKey,
    status: row.status,
    kind: row.kind,
    textChars: row.textChars,
    hasText: row.hasText,
  };
}

/**
 * Strongest match first: the recorded aggregator id, the same id (rows the
 * aggregator imported with Pintell's ids), the URL hash, then — for a file
 * without a URL — the bytes. A row already mapped to another aggregator id
 * is never taken by a weaker match.
 */
export async function resolveDocuments(
  db: Executor,
  refs: readonly DocumentRef[],
): Promise<ReadonlyMap<string, ResolvedDocument>> {
  const resolved = new Map<string, ResolvedDocument>();
  if (refs.length === 0) {
    return resolved;
  }
  const ids = [...new Set(refs.map((ref) => ref.ifiId))];
  // Local rows already given to an aggregator id in this call: two ids that
  // share a URL hash or bytes must not both claim one row (the second write of
  // `ifi_id` would erase the first mapping).
  const claimed = new Set<string>();
  const take = (ifiId: string, row: LocalDocument, matchedBy: DocumentMatch): void => {
    if (!resolved.has(ifiId) && !claimed.has(row.id)) {
      resolved.set(ifiId, { local: row, matchedBy });
      claimed.add(row.id);
    }
  };
  const byIfi = await db
    .select(DOCUMENT_COLUMNS)
    .from(documents)
    .where(inArray(documents.ifiId, ids));
  for (const row of byIfi) {
    if (row.ifiId !== null) {
      take(row.ifiId, local(row), 'ifi_id');
    }
  }
  const open = (ref: DocumentRef): boolean => !resolved.has(ref.ifiId);
  const byId = await db
    .select(DOCUMENT_COLUMNS)
    .from(documents)
    .where(
      and(
        inArray(
          documents.id,
          ids.filter((id) => !resolved.has(id)),
        ),
        PUBLIC,
        isNull(documents.ifiId),
      ),
    );
  for (const row of byId) {
    take(row.id, local(row), 'id');
  }
  const hashes = refs.filter(open).flatMap((ref) => (ref.urlHash === null ? [] : [ref.urlHash]));
  if (hashes.length > 0) {
    const byUrl = await db
      .select(DOCUMENT_COLUMNS)
      .from(documents)
      .where(and(inArray(documents.urlHash, hashes), PUBLIC, isNull(documents.ifiId)));
    const rows = new Map(byUrl.map((row) => [row.urlHash, row]));
    for (const ref of refs.filter(open)) {
      const row = ref.urlHash === null ? undefined : rows.get(ref.urlHash);
      if (row !== undefined) {
        take(ref.ifiId, local(row), 'url');
      }
    }
  }
  for (const ref of refs.filter((candidate) => open(candidate) && candidate.urlHash === null)) {
    if (ref.sha256 === null) {
      continue;
    }
    const [row] = await db
      .select(DOCUMENT_COLUMNS)
      .from(documents)
      .where(
        and(
          eq(documents.sha256, ref.sha256),
          isNull(documents.url),
          PUBLIC,
          isNull(documents.ifiId),
        ),
      )
      .orderBy(asc(documents.createdAt))
      .limit(1);
    if (row !== undefined) {
      take(ref.ifiId, local(row), 'sha256');
    }
  }
  return resolved;
}
