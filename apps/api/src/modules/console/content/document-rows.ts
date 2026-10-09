import type {
  ConsoleDocument,
  DocumentKind,
  DocumentOrigin,
  DocumentStage,
  DocumentStatus,
} from '@pintell/contracts';
import { qualified } from '@pintell/db';
import { documents, noticeDocuments, notices, requirements } from '@pintell/db/schema';
import { inArray, type SQL, sql } from 'drizzle-orm';

import { safeHttpUrl } from '../shared/sql.js';

/**
 * The pipeline stage the console shows for a stored document, from its fetch
 * status. Retryable failures are `queued` (borrowers open folders days late and
 * nothing is written off); a fetched document — text or scan — is `ready`.
 */
export function documentStage(status: DocumentStatus): DocumentStage {
  switch (status) {
    case 'awaiting_upload':
      return 'awaiting_upload';
    case 'pending':
    case 'access_denied':
    case 'unreachable':
      return 'queued';
    case 'rejected':
      return 'failed';
    case 'fetched':
    case 'no_text':
      return 'ready';
  }
}

/** The statuses behind each stage, for filtering by stage in SQL. */
export function statusesForStages(stages: readonly DocumentStage[]): DocumentStatus[] {
  const all: DocumentStatus[] = [
    'pending',
    'awaiting_upload',
    'fetched',
    'access_denied',
    'unreachable',
    'no_text',
    'rejected',
  ];
  return all.filter((status) => stages.includes(documentStage(status)));
}

/** The row the subqueries below correlate with; see `qualified`. */
const documentId = qualified(documents.id);

/** Columns `toConsoleDocument` reads; the lists come from correlated subqueries. */
export const documentColumns = {
  id: documents.id,
  url: documents.url,
  filename: documents.filename,
  kind: documents.kind,
  status: documents.status,
  origin: documents.origin,
  ownerOrganizationId: documents.ownerOrganizationId,
  contentType: documents.contentType,
  format: documents.format,
  sizeBytes: documents.sizeBytes,
  textChars: documents.textChars,
  pageCount: documents.pageCount,
  hasTextLayer: documents.hasTextLayer,
  httpStatus: documents.httpStatus,
  lastError: documents.lastError,
  attempts: documents.attempts,
  fetchedAt: documents.fetchedAt,
  createdAt: documents.createdAt,
  noticeIds: sql<
    string[]
  >`coalesce((select array_agg(${noticeDocuments.noticeId} order by ${noticeDocuments.noticeId}) from ${noticeDocuments} where ${noticeDocuments.documentId} = ${documentId}), '{}'::text[])`,
  projectIds: sql<
    string[]
  >`coalesce((select array_agg(distinct ${notices.projectId}) from ${noticeDocuments} inner join ${notices} on ${notices.id} = ${noticeDocuments.noticeId} where ${noticeDocuments.documentId} = ${documentId} and ${notices.projectId} is not null), '{}'::text[])`,
  linkContext: sql<
    string | null
  >`(select ${noticeDocuments.linkText} from ${noticeDocuments} where ${noticeDocuments.documentId} = ${documentId} and ${noticeDocuments.linkText} is not null order by ${noticeDocuments.discoveredAt} limit 1)`,
  requirements:
    sql<number>`(select count(*) from ${requirements} where ${requirements.sourceDocumentId} = ${documentId})`.mapWith(
      Number,
    ),
};

export interface DocumentRow {
  readonly id: string;
  readonly url: string | null;
  readonly filename: string | null;
  readonly kind: DocumentKind;
  readonly status: DocumentStatus;
  readonly origin: DocumentOrigin;
  readonly ownerOrganizationId: string | null;
  readonly contentType: string | null;
  readonly format: string | null;
  readonly sizeBytes: number | null;
  readonly textChars: number;
  readonly pageCount: number | null;
  readonly hasTextLayer: boolean | null;
  readonly httpStatus: number | null;
  readonly lastError: string | null;
  readonly attempts: number;
  readonly fetchedAt: Date | null;
  readonly createdAt: Date;
  readonly noticeIds: string[];
  readonly projectIds: string[];
  readonly linkContext: string | null;
  readonly requirements: number;
}

const HTTP_STATUS = { min: 100, max: 599 } as const;

/** Only ids the contract can carry: an upstream id with spaces is left out, not fatal. */
const UPSTREAM_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;

/** A link up to the space or punctuation after it (`redirect to <link>: HTTP 403`). */
const LINK_IN_TEXT = /\bhttps?:\/\/[^\s"'<>]*[^\s"'<>:.,;)]/gi;

/** Every link in a fetch error reduced to its origin (a redirect hop is named in full). */
function linksToOrigins(text: string): string {
  return text.replace(LINK_IN_TEXT, (link) => URL.parse(link)?.origin ?? '[link]');
}

/**
 * The link of an organization's private upload is the vendor's own (a shared-drive
 * link whose path can itself be a credential, see `UploadsService.submitUrl`'s
 * audit), and the file is theirs too: operators see that a link exists, from its
 * fetch error at most its host, and only a platform admin sees it in full.
 */
export function toConsoleDocument(row: DocumentRow, revealPrivateLinks: boolean): ConsoleDocument {
  const linkShown = row.ownerOrganizationId === null || revealPrivateLinks;
  const httpStatus =
    row.httpStatus !== null &&
    row.httpStatus >= HTTP_STATUS.min &&
    row.httpStatus <= HTTP_STATUS.max
      ? row.httpStatus
      : null;
  const fetched = row.status === 'fetched' || row.status === 'no_text';
  return {
    id: row.id,
    url: linkShown ? safeHttpUrl(row.url) : null,
    filename: row.filename,
    kind: row.kind,
    status: row.status,
    stage: documentStage(row.status),
    origin: row.origin,
    ownerOrganizationId: row.ownerOrganizationId,
    linkContext: row.linkContext,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes === null ? null : Math.max(0, row.sizeBytes),
    textChars: fetched ? Math.max(0, row.textChars) : null,
    pageCount: row.pageCount === null ? null : Math.max(0, row.pageCount),
    hasTextLayer: row.hasTextLayer,
    // The format the extractor chose. The schema keeps no separate parse error:
    // failures are in `lastError`, a scan is status `no_text`.
    parser: row.format,
    parseError: null,
    httpStatus,
    lastError: linkShown || row.lastError === null ? row.lastError : linksToOrigins(row.lastError),
    attempts: Math.max(0, row.attempts),
    fetchedAt: row.fetchedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    noticeIds: row.noticeIds.filter((id) => UPSTREAM_ID.test(id)),
    projectIds: row.projectIds.filter((id) => UPSTREAM_ID.test(id)),
    requirements: row.requirements,
  };
}

/** `status in (…)` for the stages asked for; a stage no status maps to matches nothing. */
export function stageCondition(stages: readonly DocumentStage[]): SQL {
  const statuses = statusesForStages(stages);
  if (statuses.length === 0) {
    return sql`false`;
  }
  return inArray(documents.status, statuses);
}
