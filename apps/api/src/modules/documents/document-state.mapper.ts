import {
  awaitsTranscription,
  type DocumentError,
  type DocumentExtraction,
  type DocumentStage,
  type DocumentState,
  type DocumentStatus,
  type DocumentRequestContact,
  type ErrorCode,
  errorCodeSchema,
  noTextReason,
} from '@pintell/contracts';

import { emailOrNull, httpUrlOrNull, textOrNull } from '../catalog/wire.js';
import type { DocumentStateRecord, NoticeContactRecord } from './document-states.repository.js';

/**
 * Where a document is in the pipeline. The table stores the fetch status;
 * the stage is derived from it and from the upload's extraction run:
 *
 * - `awaiting_upload` → the presigned PUT has not been confirmed;
 * - `pending` → `queued` (processing or fetching is queued);
 * - `access_denied` / `unreachable` / `rejected` → `failed` (a mirrored
 *   document is still retried by the harvester; the stage settles polling);
 * - `no_text` → `ready` (a scan is a normal outcome, not an error), unless the
 *   scan is queued for transcription, which is `queued` until it has a text;
 * - `fetched` → `extracting` for an upload whose private extraction has not
 *   finished, otherwise `ready`.
 *
 * A reference link — a web page the tender cites — is never fetched, so it
 * is `ready` as recorded rather than forever `queued`.
 */
export function documentStage(record: DocumentStateRecord): DocumentStage {
  if (record.kind === 'reference_link') {
    return 'ready';
  }
  switch (record.status) {
    case 'awaiting_upload':
      return 'awaiting_upload';
    case 'pending':
      return 'queued';
    case 'access_denied':
    case 'unreachable':
    case 'rejected':
      return 'failed';
    case 'no_text':
      return awaitsTranscription(record) ? 'queued' : 'ready';
    case 'fetched':
      return record.origin === 'uploaded' &&
        (record.runStatus === null || record.runStatus === 'running')
        ? 'extracting'
        : 'ready';
  }
}

const FAILURE_CODES: Readonly<Partial<Record<DocumentStatus, ErrorCode>>> = {
  access_denied: 'permission_denied',
  unreachable: 'service_unavailable',
  rejected: 'document_rejected',
};

/**
 * The stop reason as a code the client translates. The worker writes
 * `<code>: <reason>` for uploads; anything else maps from the status. The
 * reason text stays with operators: for a submitted URL it can describe how a
 * host resolved, which is exactly what a probe of internal addresses wants.
 */
export function documentError(record: DocumentStateRecord): DocumentError | null {
  const fallback = FAILURE_CODES[record.status];
  if (fallback === undefined) {
    return null;
  }
  const prefix = (record.lastError ?? '').split(':', 1)[0]?.trim() ?? '';
  const parsed = errorCodeSchema.safeParse(prefix);
  return { code: parsed.success ? parsed.data : fallback, detail: null };
}

function extraction(record: DocumentStateRecord): DocumentExtraction | null {
  // Mirrored documents are read per notice, never per document.
  if (record.origin !== 'uploaded' || record.status !== 'fetched') {
    return null;
  }
  switch (record.runStatus) {
    case null:
      return { state: 'queued', requirementsFound: null, finishedAt: null };
    case 'running':
      return { state: 'running', requirementsFound: null, finishedAt: null };
    case 'ok':
    case 'degraded':
    case 'failed':
      return {
        state: record.runStatus === 'failed' ? 'failed' : 'done',
        requirementsFound: record.runStatus === 'failed' ? null : (record.requirementsFound ?? 0),
        finishedAt: record.runFinishedAt?.toISOString() ?? null,
      };
  }
}

function count(value: number | null): number | null {
  return value === null || !Number.isFinite(value) || value < 0 ? null : Math.floor(value);
}

export function toDocumentState(record: DocumentStateRecord): DocumentState {
  const holdsText = record.status === 'fetched' || record.status === 'no_text';
  return {
    id: record.id,
    kind: record.kind,
    origin: record.origin,
    status: record.status,
    stage: documentStage(record),
    // A mirrored file's name is its URL's; an upload's and a captured file's are their own.
    filename: record.origin === 'mirrored' ? null : record.filename,
    title: record.title,
    url: httpUrlOrNull(record.url),
    format: record.format,
    sizeBytes: count(record.sizeBytes),
    pageCount: count(record.pageCount),
    textChars: holdsText ? count(record.textChars) : null,
    hasTextLayer: record.hasTextLayer,
    noTextReason: noTextReason(record),
    textSource: record.textSource,
    attempts: Math.max(0, record.attempts),
    error: documentError(record),
    extraction: extraction(record),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    fetchedAt: record.fetchedAt?.toISOString() ?? null,
  };
}

/** Readable: stored text a model can read (a scan with no text layer is not). */
export function isReadable(record: DocumentStateRecord): boolean {
  return record.status === 'fetched' && record.textChars > 0;
}

export function toRequestContact(contact: NoticeContactRecord): DocumentRequestContact {
  return {
    name: textOrNull(contact.name, 300),
    organization: textOrNull(contact.organization, 500),
    email: emailOrNull(contact.email),
    phone: textOrNull(contact.phone, 100),
    address: textOrNull(contact.address, 1000),
    website: httpUrlOrNull(contact.website),
  };
}
