import { type Column, type SQL, sql } from 'drizzle-orm';
import { CasingCache } from 'drizzle-orm/casing';

// The same conversion the client applies (`casing: 'snake_case'`), so the
// name here is the column's real name in the database.
const casing = new CasingCache('snake_case');

/**
 * `excluded.<column>` for the SET list of `onConflictDoUpdate`: the value the
 * conflicting INSERT proposed for that column.
 */
export function excluded(column: Column): SQL {
  return sql`excluded.${sql.identifier(casing.getColumnCasing(column))}`;
}
