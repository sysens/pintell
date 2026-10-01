import {
  ensureError,
  MAX_UPLOAD_BYTES,
  uploadContentTypeSchema,
  uploadFilenameSchema,
  type UploadContentType,
} from '@pintell/contracts';

import type { NoticeFormApi } from './api-context';
import type { PendingFile } from './draft';

export const MAX_UPLOAD_MEGABYTES = MAX_UPLOAD_BYTES / (1024 * 1024);

/** Windows often reports `.docx` and `.md` with an empty or unknown type; the extension decides. */
const BY_EXTENSION: Readonly<Record<string, UploadContentType>> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  html: 'text/html',
  htm: 'text/html',
  txt: 'text/plain',
  md: 'text/plain',
};

/** The file picker's `accept`: every type the document extractors read. */
export const UPLOAD_ACCEPT = [
  ...Object.keys(BY_EXTENSION).map((extension) => `.${extension}`),
  ...uploadContentTypeSchema.options,
].join(',');

export type UploadFileCheck =
  | { ok: true; filename: string; contentType: UploadContentType; sizeBytes: number }
  | { ok: false; reason: 'wrongType' | 'tooLarge' | 'empty' };

/**
 * The upload endpoint's own limits, checked when a file is picked. The content type is
 * the browser's when it is one we read, else the extension's; the presigned PUT signs it.
 */
export function checkUploadFile(file: Pick<File, 'name' | 'type' | 'size'>): UploadFileCheck {
  const declared = uploadContentTypeSchema.safeParse(file.type);
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const contentType = declared.success ? declared.data : BY_EXTENSION[extension];
  if (contentType === undefined) {
    return { ok: false, reason: 'wrongType' };
  }
  if (file.size === 0) {
    return { ok: false, reason: 'empty' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, reason: 'tooLarge' };
  }
  const named = uploadFilenameSchema.safeParse(file.name);
  const cleaned = file.name
    .replace(/[\\/\p{Cc}]/gu, '_')
    .trim()
    .slice(0, 255);
  const filename = named.success ? named.data : cleaned === '' ? 'document' : cleaned;
  return { ok: true, filename, contentType, sizeBytes: file.size };
}

/** A file that did not reach the notice; `error` is null when it failed the local checks. */
export interface FailedUpload {
  name: string;
  error: Error | null;
}

/**
 * Uploads the picked files to a saved notice, one after the other: a ticket, the PUT to
 * storage, then the completion. A file that fails does not stop the others; it is
 * returned with its reason so the operator can be told (the notice itself stays saved).
 */
export async function uploadFiles(
  api: NoticeFormApi,
  noticeId: string,
  files: readonly PendingFile[],
  onFile: (index: number) => void,
): Promise<FailedUpload[]> {
  const failed: FailedUpload[] = [];
  for (const [index, pending] of files.entries()) {
    onFile(index);
    const checked = checkUploadFile(pending.file);
    if (!checked.ok) {
      failed.push({ name: pending.file.name, error: null });
      continue;
    }
    try {
      const ticket = await api.notices.upload(noticeId, {
        filename: checked.filename,
        contentType: checked.contentType,
        sizeBytes: checked.sizeBytes,
        kind: pending.kind,
      });
      await api.putFile(ticket, pending.file);
      await api.notices.completeUpload(noticeId, ticket.documentId);
    } catch (error) {
      failed.push({ name: pending.file.name, error: ensureError(error) });
    }
  }
  return failed;
}
