import { RADAR_SANCTIONS_STALE_DAYS } from '@pintell/contracts';

import { daysBetween, epochDay, isoFromEpochDay } from './dates.js';

/** A list older than this vouches for nobody: its refresh has been failing. In the contracts: the page marks it too. */
export const LIST_FRESH_DAYS = RADAR_SANCTIONS_STALE_DAYS;

/** How old the list is on a given day, by the rule the sanction checks apply. */
export interface ListFreshness {
  /** Whole UTC calendar days since the list was last confirmed. */
  readonly ageDays: number;
  /** Days the checks still screen against it after today; negative once they stopped. */
  readonly daysLeft: number;
  /** The first day (`YYYY-MM-DD`) the checks report `stale_sanctions_list` instead. */
  readonly stopsOn: string;
  readonly stale: boolean;
}

/**
 * The staleness guard of the sanction checks, apart so the operator console
 * counts the same days: a list confirmed more than `LIST_FRESH_DAYS` calendar
 * days before `today` (`YYYY-MM-DD`, UTC) screens nobody. Null without a date.
 */
export function listFreshness(confirmedAt: string | null, today: string): ListFreshness | null {
  const day = confirmedAt === null ? null : confirmedAt.slice(0, 10);
  const start = epochDay(day);
  const ageDays = day === null ? null : daysBetween(day, today);
  if (start === null || ageDays === null) {
    return null;
  }
  return {
    ageDays,
    daysLeft: LIST_FRESH_DAYS - ageDays,
    stopsOn: isoFromEpochDay(start + LIST_FRESH_DAYS + 1),
    stale: ageDays > LIST_FRESH_DAYS,
  };
}

/** A stored list row as far as telling copies of one listing apart needs. */
export interface ListingRow {
  /** The list it came from (`idb`, `worldbank`): each list is refreshed, and ages, on its own. */
  readonly source: string;
  readonly nameKey: string;
  readonly sanctionedBy: string | null;
  readonly from: string | null;
  readonly until: string | null;
  readonly fetchedAt: Date;
}

/**
 * One row per listing: the same firm, sanctioning body and period written
 * twice is the same listing. Production holds the IDB list twice since the
 * mirror took over (Pintell's own fetch of 2026-11-15 and the feed's copy of
 * 2026-11-24, different ids), and a firm matched against both would be
 * reported twice; the newest copy wins, so a later correction is what counts.
 */
export function newestPerListing<Row extends ListingRow>(rows: readonly Row[]): Row[] {
  const newest = new Map<string, Row>();
  for (const row of rows) {
    const key = [row.nameKey, row.sanctionedBy ?? '', row.from ?? '', row.until ?? ''].join('|');
    const held = newest.get(key);
    if (held === undefined || row.fetchedAt > held.fetchedAt) {
      newest.set(key, row);
    }
  }
  return [...newest.values()];
}

/**
 * When the list was last confirmed current. Pintell's own weekly fetch stamps
 * every row; in the mirror's write mode the feed re-reads each list every six
 * hours and sends only rows that changed, so an unchanged list keeps its old
 * stamps while the feed the mirror last read to its end is current. A list's
 * age is the later of the two; with several lists (the IDB's and the World
 * Bank's own), each is dated by its own rows and the oldest dates them all,
 * so a fresh list never hides one whose refresh stopped. A mirror that stopped
 * lets them go stale as it should. No rows, no list.
 */
export function listConfirmedAt(
  rows: readonly Pick<ListingRow, 'source' | 'fetchedAt'>[],
  mirror: { readonly cursorMode: string | null; readonly caughtUpAt: Date | null } | null,
): Date | null {
  const newest = new Map<string, Date>();
  for (const row of rows) {
    const held = newest.get(row.source);
    if (held === undefined || row.fetchedAt > held) {
      newest.set(row.source, row.fetchedAt);
    }
  }
  const fed = mirror?.cursorMode === 'write' ? mirror.caughtUpAt : null;
  return [...newest.values()]
    .map((at) => (fed !== null && fed > at ? fed : at))
    .reduce<Date | null>((oldest, at) => (oldest === null || at < oldest ? at : oldest), null);
}
