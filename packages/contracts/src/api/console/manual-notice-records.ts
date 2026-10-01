import { z } from 'zod';

import {
  categorySourceSchema,
  noticeProvenanceSchema,
  noticeSourceSchema,
} from '../../enums/tenders.js';
import {
  documentKindSchema,
  documentOriginSchema,
  documentStatusSchema,
} from '../../enums/documents.js';
import { httpUrlSchema, idSchema, isoDateTimeSchema, noticeIdSchema } from '../common.js';
import { manualNoticeFieldsSchema } from './manual-notices.js';
import { consoleNoticeDetailSchema, consoleNoticeSchema } from './notices.js';
import { operatorRefSchema } from './organizations.js';

/**
 * `GET /v1/console/notices/duplicates` — notices an operator may be about to
 * enter again, asked while the form is typed. `q` is the title (or any text
 * that could be a reference); `number` with a synced `source` is the bank's
 * own notice number.
 */
export const manualNoticeDuplicatesQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(1000).optional(),
    source: noticeSourceSchema.optional(),
    number: z.string().trim().min(1).max(64).optional(),
    /** The notice being edited, so it does not match itself. */
    excludeId: noticeIdSchema.optional(),
  })
  .refine((query) => query.q !== undefined || query.number !== undefined, {
    message: 'q or number is required',
  });
export type ManualNoticeDuplicatesQuery = z.infer<typeof manualNoticeDuplicatesQuerySchema>;

/** `id`: the same notice id; `reference`: the bid reference; `title`: a similar title. */
export const NOTICE_MATCH_FIELDS = ['id', 'reference', 'title'] as const;
export const noticeMatchFieldSchema = z.enum(NOTICE_MATCH_FIELDS);
export type NoticeMatchField = z.infer<typeof noticeMatchFieldSchema>;

export const manualNoticeDuplicatesResponseSchema = z.object({
  /** The id the notice would be saved under; null when it gets a fresh `MAN-` id. */
  candidateId: noticeIdSchema.nullable(),
  matches: z.array(
    z.object({ notice: consoleNoticeSchema, matchedOn: z.array(noticeMatchFieldSchema).min(1) }),
  ),
});
export type ManualNoticeDuplicatesResponse = z.infer<typeof manualNoticeDuplicatesResponseSchema>;

/** A document linked to a manual notice, as the edit form lists it. */
export const manualNoticeDocumentSchema = z.object({
  id: idSchema,
  kind: documentKindSchema,
  origin: documentOriginSchema,
  status: documentStatusSchema,
  title: z.string().nullable(),
  filename: z.string().nullable(),
  url: httpUrlSchema.nullable(),
  /** An operator's upload for this notice (removing it deletes the file). */
  uploadedHere: z.boolean(),
});
export type ManualNoticeDocument = z.infer<typeof manualNoticeDocumentSchema>;

/** `GET /v1/console/notices/:id/manual` — a manual notice as its edit form starts from. */
export const manualNoticeRecordSchema = z.object({
  id: noticeIdSchema,
  provenance: noticeProvenanceSchema,
  /** The bank's own number when the id is a synced bank's; fixed once saved. */
  bankNoticeNumber: z.string().nullable(),
  /** Who set the stored direction: `manual` when an operator chose it. */
  categorySource: categorySourceSchema.nullable(),
  fields: manualNoticeFieldsSchema,
  documents: z.array(manualNoticeDocumentSchema),
  createdBy: operatorRefSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type ManualNoticeRecord = z.infer<typeof manualNoticeRecordSchema>;

/**
 * What a save answers: the notice, and the follow-up work (classification,
 * link discovery, indexing…) that was queued or could not be — a failed one is
 * picked up by the periodic sweeps, and the console says so.
 */
export const manualNoticeSavedSchema = z.object({
  notice: consoleNoticeDetailSchema,
  followUps: z.object({
    queued: z.array(z.string()),
    failed: z.array(z.string()),
  }),
});
export type ManualNoticeSaved = z.infer<typeof manualNoticeSavedSchema>;
