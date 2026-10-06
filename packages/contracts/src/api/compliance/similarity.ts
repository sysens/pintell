import { z } from 'zod';

const countSchema = z.number().int().nonnegative();

/**
 * Criteria one organization may have the AI similarity check read in a UTC
 * day. Each is one short model call; the allowance keeps a curious click from
 * becoming a bill.
 */
export const SIMILARITY_DAILY_LIMIT = 30;

export const SIMILARITY_REQUEST_STATUSES = ['queued', 'nothing_to_judge', 'limit_reached'] as const;
export const similarityRequestStatusSchema = z.enum(SIMILARITY_REQUEST_STATUSES);
export type SimilarityRequestStatus = z.infer<typeof similarityRequestStatusSchema>;

/**
 * `POST /v1/tenders/:id/similarity` (M3 §4.3): asks the AI whether the
 * organization's projects are the similar work this tender's open criteria
 * name. Answered by the worker; the assessment reads the judgements when it
 * is next loaded. A "no" is never held against the firm.
 */
export const similarityRequestResponseSchema = z.object({
  status: similarityRequestStatusSchema,
  /** Criteria open only on similarity, which the check will read. */
  criteria: countSchema,
  remainingToday: countSchema,
});
export type SimilarityRequestResponse = z.infer<typeof similarityRequestResponseSchema>;
