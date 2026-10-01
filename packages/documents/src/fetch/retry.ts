import { type DocumentStatus, RETRYABLE_DOCUMENT_STATUSES } from '@pintell/contracts';

import { type FetchOutcome, statusForOutcome } from './outcome.js';

export interface RetryPolicy {
  /** Delay after the first failed attempt. */
  readonly baseMinutes: number;
  /** Ceiling on any single delay. */
  readonly maxDays: number;
}

/**
 * Legacy `HARVEST_RETRY_BASE_MINUTES` / `HARVEST_RETRY_MAX_DAYS`. Long on
 * purpose: these are somebody's file server, and borrowers often open a folder
 * days after publishing the link — the window this backoff has to span.
 */
export const DEFAULT_RETRY_POLICY: RetryPolicy = { baseMinutes: 120, maxDays: 3 };

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
// 2^16 × 120 minutes is already years; the clamp only keeps the arithmetic finite.
const MAX_EXPONENT = 16;

const RETRYABLE = new Set<DocumentStatus>(RETRYABLE_DOCUMENT_STATUSES);

/**
 * Backoff before the next attempt: `base × 2^(attempts − 1)`, capped.
 *
 * `attempts` counts attempts already made, including the one that just
 * failed — so the first failure waits `base`, the second twice that.
 */
export function retryDelayMs(attempts: number, policy: RetryPolicy = DEFAULT_RETRY_POLICY): number {
  const exponent = Math.min(Math.max(Math.trunc(attempts) - 1, 0), MAX_EXPONENT);
  return Math.min(policy.baseMinutes * MINUTE_MS * 2 ** exponent, policy.maxDays * DAY_MS);
}

export function isRetryableStatus(status: DocumentStatus): boolean {
  return RETRYABLE.has(status);
}

/**
 * When to try this document again, or `null` when the outcome is settled.
 *
 * `rejected` is settled (the URL is refused outright and asking again changes
 * nothing); a fetch is settled by definition.
 */
export function nextAttemptAt(
  outcome: FetchOutcome,
  attempts: number,
  now: Date,
  policy: RetryPolicy = DEFAULT_RETRY_POLICY,
): Date | null {
  const status = statusForOutcome(outcome);
  if (status === 'fetched' || !isRetryableStatus(status)) {
    return null;
  }
  return new Date(now.getTime() + retryDelayMs(attempts, policy));
}
