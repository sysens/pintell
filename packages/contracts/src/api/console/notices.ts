import { z } from 'zod';

import {
  consultingAudienceSchema,
  consultingSubcategorySchema,
  noticeProvenanceSchema,
  noticeSourceSchema,
  tenderCategorySchema,
  tenderStageSchema,
} from '../../enums/tenders.js';
import { pageQuerySchema, pageSchema } from '../../primitives/pagination.js';
import {
  countrySchema,
  facetCountSchema,
  httpUrlSchema,
  isoDateSchema,
  isoDateTimeSchema,
  noticeIdSchema,
  projectIdSchema,
  searchTextSchema,
} from '../common.js';
import { tenderClassificationSchema } from '../tenders/detail.js';
import { operatorRefSchema } from './organizations.js';

const countSchema = z.number().int().nonnegative();

/** A notice as operators list it, with the size of its raw and sanitised bodies. */
export const consoleNoticeSchema = z.object({
  id: noticeIdSchema,
  source: noticeSourceSchema,
  /** The funder's name when `source` is `other`. */
  funderName: z.string().nullable().default(null),
  /** `manual`: entered by an operator (editable in the console). */
  provenance: noticeProvenanceSchema.default('feed'),
  noticeType: z.string(),
  noticeStatus: z.string().nullable(),
  stage: tenderStageSchema,
  countries: z.array(countrySchema),
  projectId: projectIdSchema.nullable(),
  referenceNo: z.string().nullable(),
  title: z.string(),
  publishedOn: isoDateSchema.nullable(),
  deadlineDate: isoDateSchema.nullable(),
  procurementMethodCode: z.string().nullable(),
  category: tenderCategorySchema,
  sanitizedChars: countSchema,
  rawChars: countSchema,
  lastSyncedAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  /** Null for a manual notice with no published page to send a reader to. */
  sourceUrl: httpUrlSchema.nullable(),
});
export type ConsoleNotice = z.infer<typeof consoleNoticeSchema>;

/** `GET /v1/console/notices` — newest first. */
export const consoleNoticeListQuerySchema = pageQuerySchema.extend({
  q: searchTextSchema.optional(),
  source: noticeSourceSchema.optional(),
  provenance: noticeProvenanceSchema.optional(),
  country: countrySchema.optional(),
  stage: tenderStageSchema.optional(),
  category: tenderCategorySchema.optional(),
  projectId: projectIdSchema.optional(),
  /** Upstream notice type, exactly as stored (see `GET /v1/console/notices/options`). */
  noticeType: z.string().trim().min(1).max(200).optional(),
  /** Upstream procurement method code. */
  procurementMethod: z.string().trim().min(1).max(64).optional(),
});
export type ConsoleNoticeListQuery = z.infer<typeof consoleNoticeListQuerySchema>;

/**
 * `GET /v1/console/notices/options` — the values the type and method filters
 * can take, most used first; a method carries its upstream name as `label`.
 */
export const consoleNoticeOptionsSchema = z.object({
  noticeTypes: z.array(facetCountSchema),
  procurementMethods: z.array(facetCountSchema),
});
export type ConsoleNoticeOptions = z.infer<typeof consoleNoticeOptionsSchema>;

export const consoleNoticeListResponseSchema = pageSchema(consoleNoticeSchema);
export type ConsoleNoticeListResponse = z.infer<typeof consoleNoticeListResponseSchema>;

/** The contact fields exactly as the upstream record carries them (unvalidated text). */
export const rawNoticeContactSchema = z.object({
  name: z.string().nullable(),
  organization: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  country: z.string().nullable(),
  webUrl: z.string().nullable(),
});
export type RawNoticeContact = z.infer<typeof rawNoticeContactSchema>;

/** `GET /v1/console/notices/:id` */
export const consoleNoticeDetailSchema = consoleNoticeSchema.extend({
  projectName: z.string().nullable(),
  noticeLanguage: z.string().nullable(),
  deadlineTime: z.string().nullable(),
  procurementGroup: z.string().nullable(),
  procurementMethodName: z.string().nullable(),
  subcategory: consultingSubcategorySchema.nullable(),
  audience: consultingAudienceSchema.nullable(),
  classification: tenderClassificationSchema,
  contact: rawNoticeContactSchema,
  contentHash: z.string(),
  createdAt: isoDateTimeSchema,
  /** The operator who entered a manual notice; null for a feed notice or a departed operator. */
  createdBy: operatorRefSchema.nullable(),
  /** Sanitised HTML; rendered through SafeHtml. */
  bodySanitized: z.string(),
  /** Untrusted upstream HTML — display as escaped text, never as markup. */
  bodyRaw: z.string(),
});
export type ConsoleNoticeDetail = z.infer<typeof consoleNoticeDetailSchema>;

/** `POST /v1/console/notices/:id/resanitize` — re-runs the sanitiser over the raw body. */
export const resanitizeResultSchema = z.object({
  noticeId: noticeIdSchema,
  changed: z.boolean(),
  charsBefore: countSchema,
  charsAfter: countSchema,
});
export type ResanitizeResult = z.infer<typeof resanitizeResultSchema>;
