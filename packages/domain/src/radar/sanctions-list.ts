/** A stored list row as far as telling copies of one listing apart needs. */
export interface ListingRow {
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
 * every row; in the mirror's write mode the feed re-reads the IDB list every
 * six hours and sends only rows that changed, so an unchanged list keeps its
 * old stamps while the feed the mirror last read to its end is current. The
 * later of the two is the list's age, and a mirror that stopped lets it go
 * stale as it should. No rows, no list.
 */
export function listConfirmedAt(
  rows: readonly Pick<ListingRow, 'fetchedAt'>[],
  mirror: { readonly cursorMode: string | null; readonly caughtUpAt: Date | null } | null,
): Date | null {
  const newestRow = rows.reduce<Date | null>(
    (latest, row) => (latest === null || row.fetchedAt > latest ? row.fetchedAt : latest),
    null,
  );
  if (newestRow === null) {
    return null;
  }
  const fed = mirror?.cursorMode === 'write' ? mirror.caughtUpAt : null;
  return fed !== null && fed > newestRow ? fed : newestRow;
}
