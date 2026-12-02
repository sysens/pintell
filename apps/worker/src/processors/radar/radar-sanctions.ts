import type { Database } from '@pintell/db';
import { mirrorState, sanctionsEntries } from '@pintell/db/schema';
import { listConfirmedAt, newestPerListing, type RadarSanction } from '@pintell/domain/radar';
import { eq } from 'drizzle-orm';

/** The feed the mirror reads (docs/MIRROR.md), one `mirror_state` row. */
const MIRROR_ID = 'ifi';

/**
 * The debarment list the radar screens bidders against, one row per listing
 * (`newestPerListing`), and when it was last confirmed (`listConfirmedAt`).
 */
export async function readSanctions(
  db: Database,
): Promise<{ entries: RadarSanction[]; fetchedAt: string | null }> {
  const [rows, [mirror]] = await Promise.all([
    db
      .select({
        id: sanctionsEntries.id,
        name: sanctionsEntries.name,
        nameKey: sanctionsEntries.nameKey,
        aliases: sanctionsEntries.aliases,
        source: sanctionsEntries.source,
        sanctionedBy: sanctionsEntries.sanctionedBy,
        country: sanctionsEntries.country,
        nationality: sanctionsEntries.nationality,
        practice: sanctionsEntries.practice,
        from: sanctionsEntries.fromDate,
        until: sanctionsEntries.untilDate,
        fetchedAt: sanctionsEntries.fetchedAt,
      })
      .from(sanctionsEntries),
    db
      .select({ cursorMode: mirrorState.cursorMode, caughtUpAt: mirrorState.caughtUpAt })
      .from(mirrorState)
      .where(eq(mirrorState.id, MIRROR_ID)),
  ]);
  const listings = newestPerListing(rows);
  return {
    entries: listings.map((row): RadarSanction => ({
      id: row.id,
      name: row.name,
      aliases: row.aliases,
      source: row.source,
      sanctionedBy: row.sanctionedBy,
      country: row.country,
      nationality: row.nationality,
      practice: row.practice,
      from: row.from,
      until: row.until,
    })),
    fetchedAt: listConfirmedAt(listings, mirror ?? null)?.toISOString() ?? null,
  };
}
