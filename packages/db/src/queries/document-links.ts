import { type DocumentKind, moreSpecificKind } from '@pintell/contracts';
import { and, eq, inArray, sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { documents, noticeDocuments } from '../schema/documents.js';

/** A public document link to register, by its normalised URL and that URL's hash. */
export interface DocumentLinkInput {
  readonly url: string;
  readonly urlHash: string;
  readonly kind: DocumentKind;
  /** The words that introduced the link (`notice_documents.link_text`). */
  readonly context: string | null;
  /** A title for a new row; an existing row keeps its own. */
  readonly title?: string | null;
}

export interface RegisteredDocumentLinks {
  /** Rows this call inserted: nothing had registered their URL before. */
  readonly createdIds: readonly string[];
  /** Every registered link's row, in the order of `links` (a URL given twice once). */
  readonly documentIds: readonly string[];
}

/**
 * The mirrored-document unique index is partial, so ON CONFLICT must restate
 * its predicate to infer it — unqualified, as the index was defined.
 */
const MIRRORED_INDEX = sql`${sql.identifier('owner_organization_id')} is null`;
const MIRRORED = sql`${documents.ownerOrganizationId} is null`;

/**
 * Registers public document links as `mirrored` rows (one per URL, shared by
 * every notice that links it) and links them to `noticeId`. The harvest then
 * fetches whatever is still pending. A URL introduced bare in one notice and
 * as "the ToR" in another is the ToR: the more specific kind wins and never
 * regresses. Run it inside the caller's transaction.
 */
export async function registerDocumentLinks(
  executor: Executor,
  links: readonly DocumentLinkInput[],
  noticeId: string | null,
): Promise<RegisteredDocumentLinks> {
  if (links.length === 0) {
    return { createdIds: [], documentIds: [] };
  }
  const created = await executor
    .insert(documents)
    .values(
      links.map((link) => ({
        url: link.url,
        urlHash: link.urlHash,
        kind: link.kind,
        origin: 'mirrored' as const,
        title: link.title ?? null,
      })),
    )
    .onConflictDoNothing({ target: documents.urlHash, where: MIRRORED_INDEX })
    .returning({ id: documents.id });
  const stored = await executor
    .select({ id: documents.id, urlHash: documents.urlHash, kind: documents.kind })
    .from(documents)
    .where(
      and(
        inArray(
          documents.urlHash,
          links.map((link) => link.urlHash),
        ),
        MIRRORED,
      ),
    );
  const byHash = new Map(stored.map((row) => [row.urlHash, row]));
  for (const link of links) {
    const row = byHash.get(link.urlHash);
    if (row !== undefined && moreSpecificKind(row.kind, link.kind) !== row.kind) {
      await executor.update(documents).set({ kind: link.kind }).where(eq(documents.id, row.id));
    }
  }
  const documentIds = [...new Set(links.flatMap((link) => byHash.get(link.urlHash)?.id ?? []))];
  if (noticeId !== null) {
    const pairs = links.flatMap((link) => {
      const row = byHash.get(link.urlHash);
      return row === undefined
        ? []
        : [{ noticeId, documentId: row.id, kind: link.kind, linkText: link.context }];
    });
    if (pairs.length > 0) {
      await executor.insert(noticeDocuments).values(pairs).onConflictDoNothing();
    }
  }
  return { createdIds: created.map((row) => row.id), documentIds };
}
