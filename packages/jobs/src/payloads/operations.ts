import { alertFrequencySchema, contactRequestBodySchema } from '@pintell/contracts';
import { z } from 'zod';

import { batchChain, batchLimit, entityIdSchema, jobPayload } from './common.js';

// -- enrich -------------------------------------------------------------------

/**
 * Which notices a classification batch reads (legacy `enrich_tenders`):
 * `pending` the open notices the rules never read (the schedule's sweep),
 * `archive` unread notices of the whole mirror, `reclassify` every row the
 * rules own again after a keyword change. The model is only ever asked about
 * open focus-country notices; protected labels are never overwritten.
 */
export const CLASSIFY_JOB_SCOPES = ['pending', 'archive', 'reclassify'] as const;

/**
 * Tender classification (L-10..L-12). With `noticeIds` only those notices are
 * (re)classified; otherwise the next `limit` notices of `scope`.
 */
export const classifyPayload = jobPayload({
  noticeIds: z
    .array(entityIdSchema)
    .min(1)
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, 'Notice ids must be unique')
    .optional(),
  limit: batchLimit(40, 500),
  scope: z.enum(CLASSIFY_JOB_SCOPES).default('pending'),
  /** Never call the model (legacy `--no-ai`). */
  rulesOnly: z.boolean().default(false),
  ...batchChain,
});

/**
 * Award text parsing (L-14). `reparseOlderThanVersion` re-reads awards parsed
 * by an older parser version after the parser changes.
 */
export const parseAwardsPayload = jobPayload({
  limit: batchLimit(200, 5000),
  reparseOlderThanVersion: z.number().int().min(1).optional(),
});

/** Winner website discovery; metered web search (L-15). */
export const enrichWebsitesPayload = jobPayload({
  limit: batchLimit(10, 100),
});

/** World Bank team-lead profiles; metered web search (L-06, L-15). */
export const enrichTeamLeadsPayload = jobPayload({
  limit: batchLimit(10, 100),
});

/**
 * Sweep: mirror projects that are new, due for a retry after a failure, or
 * stale (L-05) — the project step of the legacy enrichment cycle.
 */
export const syncProjectsPayload = jobPayload({
  limit: batchLimit(20, 200),
});

// -- notify -------------------------------------------------------------------

/** Tell the operators a new organization waits for review (L-42). */
export const operatorNewOrganizationPayload = jobPayload({
  organizationId: entityIdSchema,
});

/**
 * A message left on the closed site's welcome page, for the team's Telegram
 * chat. The payload is the message itself: nothing else stores it, and the
 * finished job leaves Redis with the queue's retention.
 */
export const contactRequestPayload = jobPayload({
  ...contactRequestBodySchema.pick({ name: true, email: true, message: true, locale: true }).shape,
  /** When the API accepted the form. */
  receivedAt: z.iso.datetime({ offset: true }),
});

/** Saved-search alerts of one cadence (L-63). `off` searches never get a digest. */
export const DIGEST_FREQUENCIES = ['instant', 'daily', 'weekly'] as const;
export const digestFrequencySchema = alertFrequencySchema.extract(DIGEST_FREQUENCIES);
export type DigestFrequency = z.infer<typeof digestFrequencySchema>;

export const savedSearchDigestPayload = jobPayload({
  frequency: digestFrequencySchema,
});

/** Remind organizations of deadlines on tenders they follow; the worker computes the window. */
export const deadlineReminderPayload = jobPayload({});

/** Remind organizations of profile facts time has overtaken (M3 §2); the worker reads them. */
export const profileFreshnessPayload = jobPayload({});

// -- maintenance --------------------------------------------------------------

/**
 * Drop notices outside the focus scope (L-07). A dry run unless `apply` is
 * set, so a mistaken trigger reports what would go instead of deleting it.
 */
export const pruneOutOfScopePayload = jobPayload({
  apply: z.boolean().default(false),
  /** Delete the rows but leave their bytes in object storage (legacy `--keep-blobs`). */
  keepBlobs: z.boolean().default(false),
});

export const expireAnswerCachePayload = jobPayload({});

/** Free token reservations orphaned by a crashed process; the worker applies the safe age. */
export const reclaimTokenReservationsPayload = jobPayload({});

/** Rebuild which award name keys are one firm (`company_aliases`) from every stored bidder. */
export const mergeCompaniesPayload = jobPayload({});

/** Recompute cached compliance scores for one organization, or for all of them. */
export const recomputeScoresPayload = jobPayload({
  organizationId: entityIdSchema.optional(),
});

/** Screen one organization's names against the debarment lists, or every organization's. */
export const screenOrganizationsPayload = jobPayload({
  organizationId: entityIdSchema.optional(),
});
