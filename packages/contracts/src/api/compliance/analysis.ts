import { z } from 'zod';

import { extractionStateSchema } from '../../enums/product.js';
import { isoDateTimeSchema, noticeIdSchema } from '../common.js';

const countSchema = z.number().int().nonnegative();

/** New tenders an organization may send for a model read per UTC day; re-reads are free. */
export const analysisQuotaSchema = z.object({
  used: countSchema,
  limit: countSchema,
});
export type AnalysisQuota = z.infer<typeof analysisQuotaSchema>;

/**
 * `GET /v1/tenders/:id/analysis` — where the model read of a tender stands.
 *
 * A tender is read once, on the first organization's request, and every later
 * request reuses that read: the requirements are the tender's, not the
 * bidder's, and one shared reading is what operators review and what keeps
 * two vendors from getting different lists for the same tender.
 */
export const tenderAnalysisSchema = z.object({
  noticeId: noticeIdSchema,
  state: extractionStateSchema,
  lastRunAt: isoDateTimeSchema.nullable(),
  /** This organization has asked for the read (it is then re-read when documents arrive). */
  requested: z.boolean(),
  /** A request can be made now: a model is configured and the tender is still open. */
  available: z.boolean(),
  quota: analysisQuotaSchema,
});
export type TenderAnalysis = z.infer<typeof tenderAnalysisSchema>;

/** `POST /v1/tenders/:id/analysis` — `charged` when the request used one of today's reads. */
export const analysisRequestResponseSchema = tenderAnalysisSchema.extend({
  charged: z.boolean(),
});
export type AnalysisRequestResponse = z.infer<typeof analysisRequestResponseSchema>;
