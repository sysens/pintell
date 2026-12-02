import type { Database } from '@pintell/db';
import { awardBidders, companyAliases } from '@pintell/db/schema';
import { eq, inArray, type SQL, sql, type SQLWrapper } from 'drizzle-orm';

/*
 * One firm, many spellings (docs/ARCHITECTURE.md): `company_aliases` maps a
 * name key to the key of the firm it belongs to; a key without a row is its
 * own firm. Every company read goes through these, so a page, its award
 * history, a partner suggestion and the company radar count the same firm.
 */

/** A bidder row's firm; the query must `leftJoin(companyAliases, bidderAlias)`. */
export const bidderFirm = sql<string>`coalesce(${companyAliases.firmKey}, ${awardBidders.nameKey})`;
export const bidderAlias = eq(companyAliases.nameKey, awardBidders.nameKey);

/** Bound parameters as a list: `in (${keyList(keys)})`. */
function keyList(keys: readonly string[]): SQL {
  return sql.join(
    keys.map((key) => sql`${key}`),
    sql`, `,
  );
}

/**
 * Rows whose name key (`column`) belongs to one of the firms: the firm's own
 * key, or a key aliased to it. Both halves read the name key index.
 */
export function inFirms(column: SQLWrapper, firmKeys: readonly string[]): SQL {
  if (firmKeys.length === 0) {
    return sql`false`;
  }
  // `member` names the alias table inside, apart from the one the query may join.
  return sql`(${inArray(column, [...firmKeys])} or ${column} in (select member.name_key from ${companyAliases} member where member.firm_key in (${keyList(firmKeys)})))`;
}

/** Firms any of whose spellings match `pattern` (a `like` pattern on name keys). */
export function firmMatches(firm: SQLWrapper, pattern: string): SQL {
  return sql`(${firm} like ${pattern} or ${firm} in (select member.firm_key from ${companyAliases} member where member.name_key like ${pattern}))`;
}

/** The firm a name key belongs to, and every key spelled for it (the firm's first). */
export interface FirmKeys {
  readonly firmKey: string;
  readonly keys: readonly string[];
}

/** The firm a key from a URL names: an alias opens its firm's page. */
export async function firmOf(db: Database, nameKey: string): Promise<FirmKeys> {
  const [own] = await db
    .select({ firmKey: companyAliases.firmKey })
    .from(companyAliases)
    .where(eq(companyAliases.nameKey, nameKey));
  const firmKey = own?.firmKey ?? nameKey;
  const members = await db
    .select({ nameKey: companyAliases.nameKey })
    .from(companyAliases)
    .where(eq(companyAliases.firmKey, firmKey))
    .orderBy(companyAliases.nameKey);
  return { firmKey, keys: [firmKey, ...members.map((row) => row.nameKey)] };
}

/** Every key spelled for each firm, the firm's own included. */
export async function keysOfFirms(
  db: Database,
  firmKeys: readonly string[],
): Promise<Map<string, string[]>> {
  const keys = new Map(firmKeys.map((firmKey) => [firmKey, [firmKey]]));
  if (firmKeys.length === 0) {
    return keys;
  }
  const rows = await db
    .select({ nameKey: companyAliases.nameKey, firmKey: companyAliases.firmKey })
    .from(companyAliases)
    .where(inArray(companyAliases.firmKey, [...firmKeys]))
    .orderBy(companyAliases.nameKey);
  for (const row of rows) {
    keys.get(row.firmKey)?.push(row.nameKey);
  }
  return keys;
}
