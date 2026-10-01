import { OPPORTUNITY_NOTICE_TYPES, type TenderStage } from '@pintell/contracts';

import { DEFAULT_COUNTRY_GROUP, anyInGroup } from './regions.js';

/**
 * Where a notice sits for a bidder, as pure predicates over resolved values.
 *
 * Every predicate reads `deadlineAt` — the resolved instant — and never the
 * published date: comparing midnight UTC of the closing day closed every tender
 * at the start of the day bidding actually ends, which on 2026-08-07 hid 3 of 27
 * genuinely open tenders (legacy `deadline_at`). The SQL filters in the API must
 * express the same rules; each function says what that is.
 */

const OPPORTUNITY_TYPES: ReadonlySet<string> = new Set(OPPORTUNITY_NOTICE_TYPES);

/** The notice type upstream gives every award notice, in both templates. */
export const AWARD_NOTICE_TYPE = 'Contract Award';

/** One of the two types a vendor can still respond to. SQL: `notice_type IN (…)`. */
export function isOpportunity(noticeType: string | null | undefined): boolean {
  return OPPORTUNITY_TYPES.has((noticeType ?? '').trim());
}

export function isAward(noticeType: string | null | undefined): boolean {
  return (noticeType ?? '').trim() === AWARD_NOTICE_TYPE;
}

/**
 * True/false when the deadline is known, null when it is not. The deadline
 * instant itself is still open (`>=`). SQL: `deadline_at >= now()`, which is
 * false for a null deadline — so a row this answers null for is never listed
 * as open.
 */
export function isOpen(deadlineAt: Date | null, now: Date): boolean | null {
  return deadlineAt === null ? null : deadlineAt.getTime() >= now.getTime();
}

/** Whole days left, floored like Python's `timedelta.days`; negative once closed. */
export function daysUntilDeadline(deadlineAt: Date | null, now: Date): number | null {
  if (deadlineAt === null) {
    return null;
  }
  return Math.floor((deadlineAt.getTime() - now.getTime()) / 86_400_000);
}

export interface FocusFields {
  readonly noticeType: string | null;
  readonly deadlineAt: Date | null;
  /** The publication date, `YYYY-MM-DD`; null when upstream gave none. */
  readonly publishedOn?: string | null;
  /** Every country the notice is filed under (primary first). */
  readonly countries?: readonly string[];
}

/** An opportunity whose deadline has not passed: what a bidder can act on. */
export function isActionable(notice: FocusFields, now: Date): boolean {
  return isOpportunity(notice.noticeType) && isOpen(notice.deadlineAt, now) === true;
}

/**
 * Actionable and already published. A notice can carry a future publication
 * date, and reading a tender's requirements before the borrower has announced
 * it is not something to do automatically; this is the set the scheduled
 * extraction works through. Dates compare as UTC calendar days.
 */
export function isBiddingOpen(notice: FocusFields, now: Date): boolean {
  if (!isActionable(notice, now)) {
    return false;
  }
  const published = notice.publishedOn ?? null;
  return published === null || published <= now.toISOString().slice(0, 10);
}

/** `isActionable` narrowed to the focus region. */
export function isFocus(
  notice: FocusFields,
  now: Date,
  group: string = DEFAULT_COUNTRY_GROUP,
): boolean {
  return isActionable(notice, now) && anyInGroup(notice.countries ?? [], group);
}

/**
 * The lifecycle stage shown on cards and filtered on.
 *
 * - `awarded`: a Contract Award notice.
 * - `open` / `closed`: an opportunity whose deadline is known, by whether it
 *   has passed.
 * - `information`: everything else — general procurement notices,
 *   cancellations, and an opportunity with no deadline at all, which has
 *   nothing to count down to and is never offered as open.
 *
 * SQL: awarded = `notice_type = 'Contract Award'`; open = opportunity AND
 * `deadline_at >= now()`; closed = opportunity AND `deadline_at < now()`;
 * information = the rest.
 */
export function tenderStage(
  notice: Pick<FocusFields, 'noticeType' | 'deadlineAt'>,
  now: Date,
): TenderStage {
  if (isAward(notice.noticeType)) {
    return 'awarded';
  }
  if (!isOpportunity(notice.noticeType)) {
    return 'information';
  }
  const open = isOpen(notice.deadlineAt, now);
  if (open === null) {
    return 'information';
  }
  return open ? 'open' : 'closed';
}
