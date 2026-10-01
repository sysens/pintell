import type { Sector } from '@pintell/contracts';

import type {
  CountryCorrection,
  SectorCorrection,
  SourceNotice,
  StoredListingState,
} from '../types.js';
import type { SyncRunStats } from './run-stats.js';

const DAY_MS = 86_400_000;

/** Why a detail page is read this run. `stale` and `forced` are refreshes of an unchanged row. */
export type DetailFetchReason = 'new' | 'changed' | 'stale' | 'forced';

export type DetailDecision =
  { readonly fetch: false } | { readonly fetch: true; readonly reason: DetailFetchReason };

export interface DetailFetchPolicy {
  readonly now: Date;
  /** A detail older than this is re-read even when its listing row never moved. */
  readonly refreshDays: number;
  /**
   * When the adapter's current way of reading a detail page shipped: a detail
   * read before it is re-read, so what the reader learned since (a tab, the
   * attached files) reaches every live notice, not only the new ones.
   */
  readonly readerSince: Date | null;
  /**
   * Stale re-reads still allowed this run. Past it they wait for the next run,
   * so a reader change rolls out over a few ticks rather than in one burst.
   */
  readonly staleBudget: number;
  /** Re-read every detail: the repair path after a change to how a page is read. */
  readonly refreshAll: boolean;
}

/**
 * Whether to spend a request on a notice's detail page (ADB, EBRD).
 *
 * A listing row carries what changes while a notice is live — its deadline
 * when an advertisement is extended, its state, its title — so an unchanged
 * row usually means an unchanged notice, and ~190 ADB profiles are not re-read
 * every tick for nothing. An edit to the detail page alone is invisible to that
 * test; `refreshDays` bounds how long such an edit can go unseen, and
 * `readerSince` re-reads what an older reader read before it learned more.
 */
export function decideDetailFetch(
  listingHash: string,
  stored: StoredListingState | undefined,
  policy: DetailFetchPolicy,
): DetailDecision {
  if (stored === undefined) {
    return { fetch: true, reason: 'new' };
  }
  if (stored.listingHash !== listingHash) {
    return { fetch: true, reason: 'changed' };
  }
  if (policy.refreshAll) {
    return { fetch: true, reason: 'forced' };
  }
  const freshAfter = Math.max(
    policy.now.getTime() - policy.refreshDays * DAY_MS,
    policy.readerSince?.getTime() ?? Number.NEGATIVE_INFINITY,
  );
  if (stored.detailFetchedAt !== null && stored.detailFetchedAt.getTime() > freshAfter) {
    return { fetch: false };
  }
  return policy.staleBudget > 0 ? { fetch: true, reason: 'stale' } : { fetch: false };
}

/** What to do with a batch of mapped notices, given the content hashes already stored. */
export interface UpsertPlan {
  readonly create: readonly SourceNotice[];
  readonly update: readonly SourceNotice[];
  /** Stored with the same content hash: zero writes (for ADB/EBRD, only the read time moves). */
  readonly unchangedIds: readonly string[];
}

/**
 * Idempotent upsert, decided without touching the database: a notice is only
 * written when its content hash changed, so a re-run over unchanged data
 * performs zero writes. A page can legitimately repeat an id; the last copy
 * wins, as upstream ordering intends.
 */
export function planUpserts(
  notices: readonly SourceNotice[],
  storedHashes: ReadonlyMap<string, string>,
): UpsertPlan {
  const latest = new Map<string, SourceNotice>();
  for (const notice of notices) {
    latest.set(notice.id, notice);
  }
  const create: SourceNotice[] = [];
  const update: SourceNotice[] = [];
  const unchangedIds: string[] = [];
  for (const notice of latest.values()) {
    const stored = storedHashes.get(notice.id);
    if (stored === undefined) {
      create.push(notice);
    } else if (stored === notice.contentHash) {
      unchangedIds.push(notice.id);
    } else {
      update.push(notice);
    }
  }
  return { create, update, unchangedIds };
}

/** Counts a plan into the run record once the worker has written it. */
export function recordUpsertPlan(stats: SyncRunStats, plan: UpsertPlan): void {
  stats.created += plan.create.length;
  stats.updated += plan.update.length;
  stats.unchanged += plan.unchangedIds.length;
}

/**
 * The correction for a notice whose placement moved while its listing row did
 * not (ADB's country filter can re-file a notice without touching the row), or
 * null when the stored countries already agree — a column update, never a read.
 */
export function countryCorrection(
  id: string,
  placed: { readonly country: string; readonly countries: readonly string[] },
  stored: StoredListingState,
): CountryCorrection | null {
  const same =
    placed.country === stored.country &&
    placed.countries.length === stored.countries.length &&
    placed.countries.every((country, index) => stored.countries[index] === country);
  return same ? null : { id, country: placed.country, countries: [...placed.countries] };
}

/**
 * The sector fix for a notice a listing's sector filter files differently
 * from what is stored, or null when they agree (order ignored).
 */
export function sectorCorrection(
  id: string,
  labels: readonly string[],
  sectors: readonly Sector[],
  stored: StoredListingState,
): SectorCorrection | null {
  const wanted = [...labels].sort();
  const held = [...stored.sectorLabels].sort();
  const same =
    wanted.length === held.length && wanted.every((label, index) => held[index] === label);
  return same ? null : { id, sectorLabels: [...labels], sectors: [...sectors] };
}
