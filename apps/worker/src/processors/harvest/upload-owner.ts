import { consoleUploadKey, uploadKey } from '@pintell/documents/storage';

import type { StoredDocument } from './document-store.js';

/**
 * Whose upload a document is: an organization's private file, or a file an
 * operator uploaded for a notice they entered in the console — public, like a
 * mirrored document, and kept at `consoleUploadKey`.
 */
export type UploadOwner =
  { readonly kind: 'organization'; readonly organizationId: string } | { readonly kind: 'console' };

/** An operator's upload carries its own id as its source key (the API's `consoleSourceKey`). */
const CONSOLE_SOURCE_KEY_PREFIX = 'console:';

/**
 * The owner a `process-upload` job may process the document for, or null
 * when the job and the row disagree. A job naming an organization reads
 * only that organization's upload (R6: the legacy system leaked uploads to
 * every vendor); a job naming none reads only an operator's public upload.
 */
export function uploadOwner(
  document: StoredDocument,
  organizationId: string | undefined,
): UploadOwner | null {
  if (organizationId !== undefined) {
    return document.origin === 'uploaded' && document.ownerOrganizationId === organizationId
      ? { kind: 'organization', organizationId }
      : null;
  }
  const operatorUpload =
    document.origin === 'captured' &&
    document.ownerOrganizationId === null &&
    document.sourceKey === `${CONSOLE_SOURCE_KEY_PREFIX}${document.id}`;
  return operatorUpload ? { kind: 'console' } : null;
}

/** Where the browser put the bytes. */
export function uploadObjectKey(owner: UploadOwner, documentId: string): string {
  return owner.kind === 'organization'
    ? uploadKey(owner.organizationId, documentId)
    : consoleUploadKey(documentId);
}
