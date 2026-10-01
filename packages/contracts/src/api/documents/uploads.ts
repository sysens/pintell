import { z } from 'zod';

import { documentKindSchema, type DocumentFormat } from '../../enums/documents.js';
import { httpUrlSchema, idSchema, isoDateTimeSchema, noticeIdSchema } from '../common.js';

/** Upper bound for one uploaded document; the presigned PUT binds the declared size. */
export const MAX_UPLOAD_BYTES = 60 * 1024 * 1024;

/** MIME types a vendor may upload, each mapped to the extractor that reads it. */
export const UPLOAD_CONTENT_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/html',
  'text/plain',
] as const;
export const uploadContentTypeSchema = z.enum(UPLOAD_CONTENT_TYPES);
export type UploadContentType = z.infer<typeof uploadContentTypeSchema>;

export const UPLOAD_FORMATS: Readonly<Record<UploadContentType, DocumentFormat>> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'text/html': 'html',
  'text/plain': 'text',
};

/** What a vendor may file a supplied document as (`esrs` is only ever mirrored). */
export const uploadKindSchema = documentKindSchema.exclude(['esrs']);
export type UploadKind = z.infer<typeof uploadKindSchema>;

/** A bare file name: no directories, no control characters. */
export const uploadFilenameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[^\\/\p{Cc}]+$/u, 'Expected a file name without path separators');

/** `POST /v1/tenders/:id/uploads` */
export const createUploadBodySchema = z.object({
  filename: uploadFilenameSchema,
  contentType: uploadContentTypeSchema,
  sizeBytes: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
  kind: uploadKindSchema,
});
export type CreateUploadBody = z.infer<typeof createUploadBodySchema>;

/**
 * A presigned direct-to-storage upload. The browser sends the bytes with
 * `method` to `uploadUrl`, adding exactly `headers` (the signature covers
 * them), then calls the complete endpoint.
 */
export const uploadTicketSchema = z.object({
  documentId: idSchema,
  uploadUrl: httpUrlSchema,
  method: z.literal('PUT'),
  headers: z.record(z.string(), z.string()),
  expiresAt: isoDateTimeSchema,
});
export type UploadTicket = z.infer<typeof uploadTicketSchema>;

/** `POST /v1/tenders/:id/uploads/:documentId/complete` */
export const uploadParamsSchema = z.object({
  id: noticeIdSchema,
  documentId: idSchema,
});
export type UploadParams = z.infer<typeof uploadParamsSchema>;

/**
 * `POST /v1/tenders/:id/uploads/url` — a link the vendor obtained (a shared
 * drive folder, a borrower's portal). Fetched by the worker through the
 * SSRF-safe fetcher; the response is the queued document.
 */
export const submitDocumentUrlBodySchema = z.object({
  url: httpUrlSchema,
  kind: uploadKindSchema,
});
export type SubmitDocumentUrlBody = z.infer<typeof submitDocumentUrlBodySchema>;
