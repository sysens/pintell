import type { ErrorCode } from '@pintell/contracts';

import { DEFAULT_MAX_BYTES } from '../fetch/fetcher.js';

/** An upload is held to the same ceiling as a download. */
export const MAX_UPLOAD_BYTES = DEFAULT_MAX_BYTES;

/**
 * What a vendor may upload — exactly the formats the extractors read, no
 * wider. Accepting a format nothing parses would store the bytes and then
 * report a document with no text, which reads to the vendor as "we lost your
 * file". HTML is absent on purpose: an uploaded page served back from storage
 * would be active content under our bucket's origin.
 */
export const UPLOAD_CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.markdown': 'text/markdown',
};

const ACCEPTED_TYPES = new Set(Object.values(UPLOAD_CONTENT_TYPES));

/**
 * Content type for an uploaded file, from its extension; `null` when the
 * extension is not accepted. The browser's own `type` is not trusted — it
 * sends `application/octet-stream` for anything it does not recognise — and
 * extraction sniffs magic bytes anyway, so this only has to be close enough
 * not to mislead it (and to decide whether `text/*` decoding applies).
 */
export function contentTypeForFilename(filename: string): string | null {
  const dot = filename.lastIndexOf('.');
  if (dot < 0) {
    return null;
  }
  return UPLOAD_CONTENT_TYPES[filename.slice(dot).toLowerCase()] ?? null;
}

export function isAcceptedUploadType(contentType: string): boolean {
  return ACCEPTED_TYPES.has(contentType);
}

export type UploadRefusal = Extract<
  ErrorCode,
  'invalid' | 'document_too_large' | 'unsupported_document'
>;

export type UploadCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: UploadRefusal; readonly detail: string };

/** Size and type rules for a declared upload, before any URL is signed. */
export function checkUploadRequest(
  contentType: string,
  contentLength: number,
  maxBytes = MAX_UPLOAD_BYTES,
): UploadCheck {
  if (!Number.isSafeInteger(contentLength) || contentLength < 1) {
    return { ok: false, code: 'invalid', detail: 'the file is empty' };
  }
  if (contentLength > maxBytes) {
    return {
      ok: false,
      code: 'document_too_large',
      detail: `the file exceeds ${Math.floor(maxBytes / (1024 * 1024))} MB`,
    };
  }
  if (!isAcceptedUploadType(contentType)) {
    return {
      ok: false,
      code: 'unsupported_document',
      detail: `accepted: ${Object.keys(UPLOAD_CONTENT_TYPES).join(', ')}`,
    };
  }
  return { ok: true };
}
