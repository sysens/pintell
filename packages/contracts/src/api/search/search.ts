import { z } from 'zod';

import { chunkSourceTypeSchema, retrievalModeSchema } from '../../enums/platform.js';
import { citationSourceTypeSchema, retrievalDegradedReasonSchema } from '../../enums/product.js';
import { consultingSubcategorySchema, tenderCategorySchema } from '../../enums/tenders.js';
import { idSchema, noticeIdSchema } from '../common.js';
import { pdfBoxSchema, textBlockSchema } from '../documents/source.js';

const offsetSchema = z.number().int().nonnegative();

/** The part of the tender page a record speaks for: `radar`, its risk-signals block. */
export const RECORD_SECTIONS = ['radar'] as const;
export const recordSectionSchema = z.enum(RECORD_SECTIONS);
export type RecordSection = z.infer<typeof recordSectionSchema>;

/**
 * Where a cited passage sits, for the citation dock. Disjoint shapes under one
 * discriminator: a PDF passage has a page and boxes, a text passage has
 * offsets into its source's canonical text (see `GET /v1/search/source`), and
 * a record is a live tender row with nothing to open but the tender itself.
 */
export const citationSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('pdf'),
    documentId: idSchema,
    page: z.number().int().min(1),
    pageWidth: z.number().positive(),
    pageHeight: z.number().positive(),
    boxes: z.array(pdfBoxSchema).min(1),
  }),
  z.object({
    kind: z.literal('text'),
    chunkId: idSchema,
    /** Null when the passage comes from a notice body or an award text. */
    documentId: idSchema.nullable(),
    start: offsetSchema,
    end: offsetSchema,
  }),
  /**
   * `noticeId` is null for aggregate records (e.g. the open-tender counts for the
   * question's scope); the client links those to the matching tender list instead.
   */
  z.object({
    kind: z.literal('record'),
    noticeId: noticeIdSchema.nullable(),
    /** Where on the tender page the record leads; absent for the page itself (and on older answers). */
    section: recordSectionSchema.optional(),
  }),
]);
export type Citation = z.infer<typeof citationSchema>;

/** `POST /v1/search` — a body, not a query string, so questions stay out of access logs. */
export const searchBodySchema = z
  .object({
    query: z.string().trim().min(2).max(500),
    category: tenderCategorySchema.optional(),
    /** A consulting sub-direction (legacy `subcategory`); only consulting notices carry one. */
    subcategory: consultingSubcategorySchema.optional(),
    /** What the passage comes from: a notice body, a tender document or an award (legacy `source_type`). */
    sourceType: chunkSourceTypeSchema.optional(),
    /** Restrict to one tender's notice and documents. */
    noticeId: noticeIdSchema.optional(),
    limit: z.number().int().min(1).max(50).default(10),
  })
  .refine(
    (body) =>
      body.subcategory === undefined ||
      body.category === undefined ||
      body.category === 'consulting',
    { path: ['subcategory'], error: 'A subcategory belongs to the consulting category only.' },
  );
export type SearchBody = z.infer<typeof searchBodySchema>;

export const searchResultSchema = z.object({
  /** Null for `record` results, which are rows rather than indexed passages. */
  chunkId: idSchema.nullable(),
  sourceType: citationSourceTypeSchema,
  noticeId: noticeIdSchema.nullable(),
  documentId: idSchema.nullable(),
  title: z.string(),
  snippet: z.string(),
  page: z.number().int().min(1).nullable(),
  /** Orders results within this response only; never compare across responses. */
  score: z.number(),
  citation: citationSchema,
});
export type SearchResult = z.infer<typeof searchResultSchema>;

export const searchResponseSchema = z.object({
  results: z.array(searchResultSchema),
  /** Anything but `hybrid` is shown to the user as a degraded search. */
  retrieval: retrievalModeSchema,
  degradedReason: retrievalDegradedReasonSchema.nullable(),
  tookMs: z.number().int().nonnegative(),
});
export type SearchResponse = z.infer<typeof searchResponseSchema>;

/** `GET /v1/search/source?chunkId=` */
export const searchSourceQuerySchema = z.object({ chunkId: idSchema });
export type SearchSourceQuery = z.infer<typeof searchSourceQuerySchema>;

/**
 * The exact canonical string a text citation's offsets index, with the
 * source's own paragraphs located inside it (empty for sources without markup).
 */
export const searchSourceSchema = z.object({
  chunkId: idSchema,
  sourceType: citationSourceTypeSchema.exclude(['record']),
  noticeId: noticeIdSchema.nullable(),
  documentId: idSchema.nullable(),
  title: z.string(),
  text: z.string(),
  blocks: z.array(textBlockSchema),
  /** The chunk itself inside `text`. */
  highlight: z.object({ start: offsetSchema, end: offsetSchema }),
});
export type SearchSource = z.infer<typeof searchSourceSchema>;
