import { z } from 'zod';

import {
  documentFormatSchema,
  documentKindSchema,
  documentOriginSchema,
  documentStatusSchema,
  noTextReasonSchema,
  textSourceSchema,
} from '../../enums/documents.js';
import { documentStageSchema, extractionStateSchema } from '../../enums/product.js';
import { errorCodeSchema } from '../../primitives/errors.js';
import { httpUrlSchema, idSchema, isoDateTimeSchema } from '../common.js';
import { documentRequestContactSchema } from '../tenders/contacts.js';
import {
  projectDocumentSchema,
  projectPendingSchema,
  projectSummarySchema,
} from '../tenders/projects.js';

const countSchema = z.number().int().nonnegative();

/** Why a document stopped. `code` is translated by the client; `detail` is for operators. */
export const documentErrorSchema = z.object({
  code: errorCodeSchema,
  detail: z.string().nullable(),
});
export type DocumentError = z.infer<typeof documentErrorSchema>;

/** What reading one document produced, once extraction has run on it. */
export const documentExtractionSchema = z.object({
  state: extractionStateSchema,
  requirementsFound: countSchema.nullable(),
  finishedAt: isoDateTimeSchema.nullable(),
});
export type DocumentExtraction = z.infer<typeof documentExtractionSchema>;

/**
 * `GET /v1/documents/:id` — one document and where it is in the pipeline.
 * Clients poll this after an upload until `stage` is `ready` or `failed`.
 * `status` `no_text` with stage `ready` is a normal outcome (a scan), not an error;
 * `noTextReason` says which.
 */
export const documentStateSchema = z.object({
  id: idSchema,
  kind: documentKindSchema,
  origin: documentOriginSchema,
  status: documentStatusSchema,
  stage: documentStageSchema,
  /**
   * The file's own name: an upload's, or the name the bank served a captured
   * file under; null for mirrored documents, which are named by their URL.
   */
  filename: z.string().nullable(),
  /**
   * What the source calls the document, when it names it: an ECEPP file's section
   * (`4. Eligibility and Qualification Criteria`), a link's `section — file` label.
   */
  title: z.string().nullable().default(null),
  /** Where the bytes came from; null for file uploads. */
  url: httpUrlSchema.nullable(),
  format: documentFormatSchema.nullable(),
  sizeBytes: countSchema.nullable(),
  pageCount: countSchema.nullable(),
  textChars: countSchema.nullable(),
  hasTextLayer: z.boolean().nullable(),
  /** Why no text came out, for `no_text` (a scan, an unopened archive…); null otherwise. */
  noTextReason: noTextReasonSchema.nullable().default(null),
  /**
   * Where the stored text comes from: `transcribed` for a scan whose pages the
   * model transcribed, `extracted` for a file read through its own text layer;
   * null while the document holds no text.
   */
  textSource: textSourceSchema.nullable().default(null),
  attempts: countSchema,
  error: documentErrorSchema.nullable(),
  extraction: documentExtractionSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  fetchedAt: isoDateTimeSchema.nullable(),
});
export type DocumentState = z.infer<typeof documentStateSchema>;

/** The notice's parent project and its published documents. */
export const tenderProjectDocumentsSchema = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('ready'),
    project: projectSummarySchema,
    documents: z.array(projectDocumentSchema),
  }),
  projectPendingSchema,
  /** The notice names no project. */
  z.object({ state: z.literal('none') }),
]);
export type TenderProjectDocuments = z.infer<typeof tenderProjectDocumentsSchema>;

/** `GET /v1/tenders/:id/documents` */
export const tenderDocumentsSchema = z.object({
  project: tenderProjectDocumentsSchema,
  /**
   * Public, visible to every member: found through a link (`origin`
   * `mirrored`, including the web pages a tender cites, kind
   * `reference_link`) or captured from the bank's portal (`captured`).
   */
  mirrored: z.array(documentStateSchema),
  /** Supplied by the viewer's organization; private to it. */
  uploads: z.array(documentStateSchema),
  canExtract: z.boolean(),
  /** Set only while nothing readable is held — who to ask for the documents. */
  requestContact: documentRequestContactSchema.nullable(),
});
export type TenderDocuments = z.infer<typeof tenderDocumentsSchema>;

/** `GET /v1/documents/:id/file` — a short-lived presigned GET. */
export const documentFileSchema = z.object({
  url: httpUrlSchema,
  expiresAt: isoDateTimeSchema,
  filename: z.string().nullable(),
  contentType: z.string().nullable(),
});
export type DocumentFile = z.infer<typeof documentFileSchema>;
