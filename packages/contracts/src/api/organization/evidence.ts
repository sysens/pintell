import { z } from 'zod';

import { EVIDENCE_TYPES } from '../../compliance/profile-vocabularies.js';
import { httpUrlSchema, idSchema, isoDateTimeSchema } from '../common.js';
import { uploadFilenameSchema } from '../documents/uploads.js';

/** Evidence is a scan or a signed document: PDF, an image, or a Word file. */
export const EVIDENCE_CONTENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;
export const evidenceContentTypeSchema = z.enum(EVIDENCE_CONTENT_TYPES);

/** A contract scan rarely passes 10 MB; 20 MB leaves room for a long certificate. */
export const MAX_EVIDENCE_BYTES = 20 * 1024 * 1024;

export const evidenceTypeSchema = z.enum(EVIDENCE_TYPES);

const isoDateSchema = z.iso.date();

/** One evidence document of the organization (M3 Notes §2, `documents[]`). */
export const evidenceDocumentSchema = z.object({
  id: idSchema,
  evidenceType: evidenceTypeSchema,
  label: z.string().max(200).nullable(),
  filename: z.string().min(1).max(255),
  contentType: z.string().min(1).max(200),
  sizeBytes: z.number().int().positive(),
  status: z.enum(['awaiting_upload', 'stored']),
  issuedOn: isoDateSchema.nullable(),
  createdAt: isoDateTimeSchema,
});
export type EvidenceDocument = z.infer<typeof evidenceDocumentSchema>;

/** `GET /v1/organization/evidence` — newest first; only stored documents can back a fact. */
export const evidenceListSchema = z.object({ items: z.array(evidenceDocumentSchema) });
export type EvidenceList = z.infer<typeof evidenceListSchema>;

/** `POST /v1/organization/evidence` */
export const createEvidenceBodySchema = z.object({
  evidenceType: evidenceTypeSchema,
  label: z.string().trim().max(200).optional(),
  filename: uploadFilenameSchema,
  contentType: evidenceContentTypeSchema,
  sizeBytes: z.number().int().min(1).max(MAX_EVIDENCE_BYTES),
  issuedOn: isoDateSchema.optional(),
});
export type CreateEvidenceBody = z.infer<typeof createEvidenceBodySchema>;

/** A presigned direct-to-storage upload of one evidence document. */
export const evidenceUploadTicketSchema = z.object({
  documentId: idSchema,
  uploadUrl: httpUrlSchema,
  method: z.literal('PUT'),
  headers: z.record(z.string(), z.string()),
  expiresAt: isoDateTimeSchema,
});
export type EvidenceUploadTicket = z.infer<typeof evidenceUploadTicketSchema>;

/** `GET /v1/organization/evidence/:id/file` — a short-lived download link. */
export const evidenceFileSchema = z.object({ url: httpUrlSchema, expiresAt: isoDateTimeSchema });
export type EvidenceFile = z.infer<typeof evidenceFileSchema>;
