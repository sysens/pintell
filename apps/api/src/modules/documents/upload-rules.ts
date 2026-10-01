import {
  type CreateUploadBody,
  type DocumentFormat,
  type ErrorCode,
  MAX_UPLOAD_BYTES,
  UPLOAD_FORMATS,
  type UploadContentType,
} from '@pintell/contracts';
import { sanitizeFilename } from '@pintell/documents/storage';

import { AppError } from '../../common/errors/app-error.js';

/**
 * The vendor upload ceiling. The contract (and the fetcher) allow 60 MB; a
 * Terms of Reference or bidding document is a few MB, and 25 MB keeps one
 * organization's uploads from monopolising the extraction queue.
 */
export const VENDOR_UPLOAD_MAX_BYTES = 25 * 1024 * 1024;

/**
 * Accepted file name extensions per declared type: exactly what the
 * extractors read — PDF, Word, Excel, plain text and Markdown (sent as
 * `text/plain`). HTML has no extension here on purpose: an uploaded page
 * served back from storage would be active content under the bucket's origin.
 */
export const UPLOAD_EXTENSIONS: Readonly<Record<UploadContentType, readonly string[]>> = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'text/plain': ['.txt', '.md', '.markdown'],
  'text/html': [],
};

/** What an uploader may send: a size ceiling and the file name extensions per declared type. */
export interface UploadPolicy {
  readonly maxBytes: number;
  readonly extensions: Readonly<Record<UploadContentType, readonly string[]>>;
}

export const VENDOR_UPLOAD_POLICY: UploadPolicy = {
  maxBytes: VENDOR_UPLOAD_MAX_BYTES,
  extensions: UPLOAD_EXTENSIONS,
};

/**
 * Operators upload public files for the notices they enter: up to the
 * contract's ceiling (the size the worker's own check allows), and saved web
 * pages too. A stored page is never active content: downloads of HTML are
 * served as plain text (`presignDownload`), exactly as mirrored pages are.
 */
export const OPERATOR_UPLOAD_POLICY: UploadPolicy = {
  maxBytes: MAX_UPLOAD_BYTES,
  extensions: { ...UPLOAD_EXTENSIONS, 'text/html': ['.html', '.htm'] },
};

export interface AcceptedUpload {
  readonly filename: string;
  readonly format: DocumentFormat;
}

function refuse(code: ErrorCode, status: number, path: string, issue: string): AppError {
  return new AppError(code, status, undefined, { fields: [{ path, code: issue }] });
}

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot < 0 ? '' : filename.slice(dot).toLowerCase();
}

/**
 * Checks a declared upload before anything is signed or stored: size within
 * the uploader's ceiling, a type the extractors read, and a file name whose
 * extension agrees with the declared type (a `.exe` declared as a PDF is
 * refused here; the worker still sniffs the bytes after upload).
 */
export function acceptUpload(
  body: CreateUploadBody,
  policy: UploadPolicy = VENDOR_UPLOAD_POLICY,
): AcceptedUpload {
  if (body.sizeBytes > policy.maxBytes) {
    throw refuse('document_too_large', 413, 'sizeBytes', 'too_big');
  }
  const extensions = policy.extensions[body.contentType];
  if (extensions.length === 0) {
    throw refuse('unsupported_document', 415, 'contentType', 'invalid_value');
  }
  const filename = sanitizeFilename(body.filename);
  if (!extensions.includes(extensionOf(filename))) {
    throw refuse('unsupported_document', 415, 'filename', 'invalid_format');
  }
  return { filename, format: UPLOAD_FORMATS[body.contentType] };
}

/** The HTTP status for a storage refusal code. */
export function refusalStatus(code: ErrorCode): number {
  if (code === 'document_too_large') {
    return 413;
  }
  return code === 'unsupported_document' ? 415 : 400;
}

/**
 * A vendor-supplied link, beyond what the contract's http(s) check covers.
 * Credentials in a URL would be stored and shown back; they are refused.
 * Everything about reachability (private ranges, redirects, DNS pinning) is
 * the worker's SSRF-safe fetcher's job — the API never fetches the URL.
 */
export function acceptDocumentUrl(raw: string): string {
  const url = URL.parse(raw);
  if (url === null) {
    throw refuse('invalid', 400, 'url', 'invalid_format');
  }
  if (url.username !== '' || url.password !== '') {
    throw refuse('invalid', 400, 'url', 'invalid_format');
  }
  return raw;
}
