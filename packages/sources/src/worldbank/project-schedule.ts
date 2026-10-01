import { cleanText } from '../shared/text.js';
import type { SourceNotice } from '../types.js';

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/**
 * Past 2^16 the delay has long hit the cap; clamping the exponent first keeps a
 * long-broken row from computing a date no database column can hold.
 */
const MAX_BACKOFF_EXPONENT = 16;

export interface ProjectRetrySettings {
  readonly retryBaseMinutes: number;
  readonly retryMaxDays: number;
}

/**
 * Wait after `errorCount` consecutive failures: doubles from the base and stops
 * at the cap, so a project upstream has never heard of costs two requests a
 * week instead of two every quarter of an hour.
 */
export function projectRetryDelayMs(errorCount: number, settings: ProjectRetrySettings): number {
  const exponent = Math.min(Math.max(errorCount - 1, 0), MAX_BACKOFF_EXPONENT);
  const delay = settings.retryBaseMinutes * MINUTE_MS * 2 ** exponent;
  return Math.min(delay, settings.retryMaxDays * DAY_MS);
}

/** The retry bookkeeping a project row carries after an attempt. */
export interface ProjectAttempt {
  readonly attemptedAt: Date;
  readonly errorCount: number;
  readonly nextRetryAt: Date | null;
  readonly lastError: string;
}

/**
 * Every attempt is recorded, whatever its outcome: success clears the error
 * state, a failure arms the widening backoff. Without the failure branch one
 * upstream hiccup froze a project out for good, because the row still existed.
 */
export function recordProjectAttempt(
  previousErrorCount: number,
  failure: string | null,
  now: Date,
  settings: ProjectRetrySettings,
): ProjectAttempt {
  if (failure === null) {
    return { attemptedAt: now, errorCount: 0, nextRetryAt: null, lastError: '' };
  }
  const errorCount = previousErrorCount + 1;
  return {
    attemptedAt: now,
    errorCount,
    nextRetryAt: new Date(now.getTime() + projectRetryDelayMs(errorCount, settings)),
    lastError: failure.slice(0, 2000),
  };
}

/** What choosing needs to know about a mirrored project. */
export interface ProjectScheduleState {
  readonly projectId: string;
  readonly errorCount: number;
  readonly nextRetryAt: Date | null;
  readonly fetchedAt: Date | null;
}

/** The next batch, and why each entry is in it. */
export interface PendingProjects {
  readonly new: readonly string[];
  readonly retry: readonly string[];
  readonly stale: readonly string[];
  /** New first: a notice nobody can research yet outranks a refresh of a fortnight-old one. */
  readonly ids: readonly string[];
}

/**
 * Chooses the next projects to mirror, in three tiers filled in order until
 * `limit`:
 *
 * 1. new — seen on a notice, never mirrored; a reader opening that notice sees nothing yet;
 * 2. retry — the last attempt failed and its backoff has elapsed, soonest due first;
 * 3. stale — healthy but older than `refreshDays`, oldest (or never fetched) first,
 *    because projects gain documents for years and the ESRS often lands late.
 *
 * `candidates` feed only tier 1; tiers 2 and 3 come from the mirrored rows, so
 * a project stays maintained after its notices leave the focus feed. The
 * worker may pre-filter `mirrored` in SQL with the same predicates.
 */
export function selectPendingProjects(
  candidates: readonly (string | null | undefined)[],
  mirrored: readonly ProjectScheduleState[],
  options: { readonly limit: number; readonly now: Date; readonly refreshDays: number },
): PendingProjects {
  const known = new Set(mirrored.map((state) => state.projectId));
  const fresh = [...new Set(candidates.map((raw) => cleanText(raw, 32)))]
    .filter((id) => id !== '' && !known.has(id))
    .slice(0, Math.max(options.limit, 0));

  const now = options.now.getTime();
  const retry = mirrored
    .filter((state) => state.errorCount > 0 && isAtOrBefore(state.nextRetryAt, now))
    .sort((left, right) => compareTimes(left.nextRetryAt, right.nextRetryAt))
    .slice(0, Math.max(options.limit - fresh.length, 0))
    .map((state) => state.projectId);

  const cutoff = now - options.refreshDays * DAY_MS;
  const stale = mirrored
    .filter(
      (state) =>
        state.errorCount === 0 && (state.fetchedAt === null || state.fetchedAt.getTime() < cutoff),
    )
    .sort((left, right) => compareTimes(left.fetchedAt, right.fetchedAt))
    .slice(0, Math.max(options.limit - fresh.length - retry.length, 0))
    .map((state) => state.projectId);

  return { new: fresh, retry, stale, ids: [...fresh, ...retry, ...stale] };
}

function isAtOrBefore(moment: Date | null, now: number): boolean {
  return moment !== null && moment.getTime() <= now;
}

/** Ascending, a missing time first (never fetched is the stalest of all). */
function compareTimes(left: Date | null, right: Date | null): number {
  if (left === null || right === null) {
    return (left === null ? 0 : 1) - (right === null ? 0 : 1);
  }
  return left.getTime() - right.getTime();
}

/**
 * The project id a notice can be joined to in the World Bank project mirror,
 * or null. World Bank notices only: an ADB number (`54045-001`) or an EBRD one
 * fed to the projects API would fail, then return through the retry tier on a
 * widening backoff for as long as the notice stays open.
 */
export function linkableProjectId(
  notice: Pick<SourceNotice, 'source' | 'projectId'>,
): string | null {
  if (notice.source !== 'worldbank') {
    return null;
  }
  const id = cleanText(notice.projectId, 32);
  return id === '' ? null : id;
}

/**
 * The project a notice points at, when that project is mirrored — never a
 * dangling key. A notice usually arrives before its project; the worker links
 * the waiting notices when the project lands.
 */
export function projectRefFor(
  notice: Pick<SourceNotice, 'source' | 'projectId'>,
  mirroredProjectIds: ReadonlySet<string>,
): string | null {
  const id = linkableProjectId(notice);
  return id !== null && mirroredProjectIds.has(id) ? id : null;
}
