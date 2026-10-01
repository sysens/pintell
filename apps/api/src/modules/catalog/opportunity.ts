import type { DatabaseHandle } from '@pintell/db';
import { type OpportunityDetails, opportunityDetailsSchema } from '@pintell/contracts';
import { notices } from '@pintell/db/schema';
import { eq } from 'drizzle-orm';

/**
 * The stored opportunity facts as the contract states them, or null. The
 * column is written through the same schema, so a row that fails it is one
 * written before a schema change: it is withheld rather than sent malformed
 * (PACKAGES.md, "Server obligations").
 */
export function storedOpportunity(value: OpportunityDetails | null): OpportunityDetails | null {
  if (value === null) {
    return null;
  }
  const parsed = opportunityDetailsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** One notice's opportunity facts, for reads that need nothing else of the row. */
export async function readOpportunity(
  database: DatabaseHandle,
  noticeId: string,
): Promise<OpportunityDetails | null> {
  const [row] = await database.db
    .select({ opportunity: notices.opportunity })
    .from(notices)
    .where(eq(notices.id, noticeId))
    .limit(1);
  return storedOpportunity(row?.opportunity ?? null);
}
