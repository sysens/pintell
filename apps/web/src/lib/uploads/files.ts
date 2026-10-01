import {
  MAX_UPLOAD_BYTES,
  UPLOAD_CONTENT_TYPES,
  uploadContentTypeSchema,
  uploadFilenameSchema,
  type UploadContentType,
} from '@pintell/contracts';

const BY_EXTENSION: Readonly<Record<string, UploadContentType>> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  html: 'text/html',
  htm: 'text/html',
  txt: 'text/plain',
};

/** The `accept` attribute of the file picker: every type the extractors read. */
export const UPLOAD_ACCEPT = [
  ...Object.keys(BY_EXTENSION).map((ext) => `.${ext}`),
  ...UPLOAD_CONTENT_TYPES,
].join(',');

export type FileProblem = 'empty' | 'too_large' | 'unsupported_type';

export type CheckedFile =
  | { ok: true; filename: string; contentType: UploadContentType; sizeBytes: number }
  | { ok: false; problem: FileProblem };

/**
 * The content type an upload is declared with: the browser's own type when it
 * is one we read, else the extension's (Windows often reports `.docx` as an
 * empty type). The presigned PUT signs this type, so it must be decided once.
 */
export function uploadContentType(name: string, browserType: string): UploadContentType | null {
  const declared = uploadContentTypeSchema.safeParse(browserType);
  if (declared.success) {
    return declared.data;
  }
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  return BY_EXTENSION[extension] ?? null;
}

/** A bare file name the API accepts: separators and control characters replaced, length capped. */
export function uploadFilename(name: string): string {
  const parsed = uploadFilenameSchema.safeParse(name);
  if (parsed.success) {
    return parsed.data;
  }
  const cleaned = name
    .replace(/[\\/\p{Cc}]/gu, '_')
    .trim()
    .slice(0, 255);
  return cleaned === '' ? 'document' : cleaned;
}

/** Checks a picked or dropped file before any request is made. */
export function checkFile(file: Pick<File, 'name' | 'type' | 'size'>): CheckedFile {
  if (file.size === 0) {
    return { ok: false, problem: 'empty' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, problem: 'too_large' };
  }
  const contentType = uploadContentType(file.name, file.type);
  if (contentType === null) {
    return { ok: false, problem: 'unsupported_type' };
  }
  return { ok: true, filename: uploadFilename(file.name), contentType, sizeBytes: file.size };
}
