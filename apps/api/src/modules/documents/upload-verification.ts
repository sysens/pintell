import { type ObjectStore, uploadKey } from '@pintell/documents/storage';

import { AppError } from '../../common/errors/app-error.js';
import type { UploadsRepository } from './uploads.repository.js';

/** An upload as it was signed: whose it is and what its bytes were declared to be. */
export interface SignedUpload {
  readonly organizationId: string;
  readonly documentId: string;
  readonly size: number | null;
  readonly contentType: string | null;
}

/**
 * Confirms the stored object is what the presigned PUT was signed for. Answers
 * 409 while the bytes have not landed; bytes that are not what was signed are
 * refused for good — the row is marked rejected and the object deleted, so
 * nothing undeclared is kept under the organization's name.
 */
export async function requireLandedUpload(
  store: Pick<ObjectStore, 'verifyUpload' | 'deleteObject'>,
  uploads: Pick<UploadsRepository, 'markRejected'>,
  upload: SignedUpload,
): Promise<void> {
  if (upload.size === null || upload.contentType === null) {
    throw new AppError('upload_incomplete', 409);
  }
  const key = uploadKey(upload.organizationId, upload.documentId);
  const verification = await store.verifyUpload(key, {
    size: upload.size,
    contentType: upload.contentType,
  });
  if (verification.ok) {
    return;
  }
  if (verification.reason === 'missing') {
    throw new AppError('upload_incomplete', 409);
  }
  await uploads.markRejected(
    upload.documentId,
    upload.organizationId,
    `document_rejected: ${verification.reason}`,
  );
  await store.deleteObject(key);
  throw new AppError('document_rejected', 422);
}
