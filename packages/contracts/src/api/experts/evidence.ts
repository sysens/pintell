import { z } from 'zod';

import { errorCodeSchema } from '../../primitives/errors.js';
import { isoDateTimeSchema } from '../common.js';
import { matchOutcomeSchema } from './match-outcome.js';

/*
 * The evidence check of an expert search: for the candidates shown under a
 * position, a model reads each profile and says what it shows of every
 * requirement of the position, quoting the profile. Asked for by a member,
 * position by position; paid from the organization's token budget. The model
 * gives no score — the score is computed from its outcomes — and a claim
 * whose quote is not in the profile, word for word, is not kept.
 */

/**
 * What a position asks, as the check puts it to the model: the role its title
 * names, years in the specialty and what that specialty is, similar
 * assignments, years overall, the education, the languages and the region,
 * and the document's own summary where it states nothing else.
 */
export const EVIDENCE_REQUIREMENTS = [
  'role',
  'specific',
  'similar',
  'experience',
  'education',
  'languages',
  'qualifications',
] as const;
export const evidenceRequirementSchema = z.enum(EVIDENCE_REQUIREMENTS);
export type EvidenceRequirementId = z.infer<typeof evidenceRequirementSchema>;

/** A position's id within its search: `p1`, `p2`, … in the order the search shows them. */
export const searchPositionIdSchema = z.string().regex(/^p\d{1,4}$/u);

/** What one profile shows of one requirement. */
export const expertEvidenceItemSchema = z.object({
  requirement: evidenceRequirementSchema,
  outcome: matchOutcomeSchema,
  /** Words of the profile the outcome rests on, found in it verbatim; null when there are none. */
  quote: z.string().nullable(),
  /** One sentence why, in the language of whoever asked for the check. */
  reason: z.string(),
});
export type ExpertEvidenceItem = z.infer<typeof expertEvidenceItemSchema>;

/**
 * A check as it is kept (`expert_search_evidence`): under the search and the
 * position, by expert. `requirementsKey` says which wording of the
 * requirements it answers: a check of another wording is not shown.
 */
export const storedExpertEvidenceSchema = z.object({
  requirementsKey: z.string().min(1),
  items: z.array(expertEvidenceItemSchema),
  model: z.string(),
  promptVersion: z.string(),
  checkedAt: isoDateTimeSchema,
});
export type StoredExpertEvidence = z.infer<typeof storedExpertEvidenceSchema>;

/** A check as a match shows it. */
export const expertEvidenceSchema = z.object({
  /** 0 to 100, from the outcomes, by the weights the fit is computed with. */
  score: z.number().int().min(0).max(100),
  items: z.array(expertEvidenceItemSchema),
  model: z.string(),
  checkedAt: isoDateTimeSchema,
});
export type ExpertEvidence = z.infer<typeof expertEvidenceSchema>;

/** Where a position's check stands: nothing asked, one under way, or the last one failed. */
export const EVIDENCE_CHECK_STATES = ['idle', 'running', 'failed'] as const;
export const evidenceCheckStateSchema = z.enum(EVIDENCE_CHECK_STATES);
export type EvidenceCheckState = z.infer<typeof evidenceCheckStateSchema>;

export const evidenceCheckSchema = z.object({
  state: evidenceCheckStateSchema,
  /** Why the last check failed (`quota_exhausted`, `service_unavailable`). */
  failureCode: errorCodeSchema.nullable(),
});
export type EvidenceCheck = z.infer<typeof evidenceCheckSchema>;

/**
 * Profiles an organization may have checked per UTC day. Each is one model
 * call of about a cent; the allowance keeps a curious click from becoming a bill.
 */
export const EXPERT_EVIDENCE_DAILY_LIMIT = 100;

export const EVIDENCE_REQUEST_STATUSES = ['queued', 'nothing_to_check', 'limit_reached'] as const;
export const evidenceRequestStatusSchema = z.enum(EVIDENCE_REQUEST_STATUSES);
export type EvidenceRequestStatus = z.infer<typeof evidenceRequestStatusSchema>;

/**
 * `POST /v1/organization/expert-searches/:id/positions/:positionId/evidence`:
 * asks for the candidates shown under the position to be checked. Answered by
 * the worker; the search shows the evidence when it is next loaded.
 */
export const evidenceRequestResponseSchema = z.object({
  status: evidenceRequestStatusSchema,
  /** Profiles queued for the check: those shown that no check has read yet. */
  candidates: z.number().int().nonnegative(),
  remainingToday: z.number().int().nonnegative(),
});
export type EvidenceRequestResponse = z.infer<typeof evidenceRequestResponseSchema>;

const EVIDENCE_PREFIX = 'pintell:expert-evidence:v1';

/**
 * Where a check under way is noted (Redis; the API writes `running`, the
 * worker clears it or leaves why it failed — a runtime contract between the
 * two). The checks themselves are rows of `expert_search_evidence`.
 * - `run`: `running`, or `failed:<code>` for a while after a check that failed.
 */
export const EXPERT_EVIDENCE_KEYS = {
  run: (searchId: string, positionId: string): string =>
    `${EVIDENCE_PREFIX}:run:${searchId}:${positionId}`,
} as const;

/** A check that never reported back stops showing as under way after this. */
export const EXPERT_EVIDENCE_RUN_TTL_SECONDS = 15 * 60;

/** What the `run` key says, read back. */
export function parseEvidenceRun(value: string | null): EvidenceCheck {
  if (value === 'running') {
    return { state: 'running', failureCode: null };
  }
  const code = errorCodeSchema.safeParse(value?.startsWith('failed:') ? value.slice(7) : null);
  return code.success
    ? { state: 'failed', failureCode: code.data }
    : { state: 'idle', failureCode: null };
}
