import type { DocumentState } from '@pintell/contracts';

/** Mirrored fetch outcomes that leave nothing readable. */
export const UNREADABLE_STATUSES: ReadonlySet<DocumentState['status']> = new Set([
  'access_denied',
  'unreachable',
  'rejected',
]);

/** A document that yields text now or will once processed; decides whether a one-off slot is filled. */
export function isUsableDocument(document: DocumentState): boolean {
  return document.stage !== 'failed' && !UNREADABLE_STATUSES.has(document.status);
}

/** A document whose text has been read: what the requirements can have come from. */
export function isReadDocument(document: DocumentState): boolean {
  return document.stage === 'ready' && document.status !== 'no_text' && isUsableDocument(document);
}
