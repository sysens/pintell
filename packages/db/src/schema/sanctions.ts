import type { ScreeningResult } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import { check, date, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { organizations } from './accounts.js';
import { timestamptz } from './columns.js';

/**
 * One firm or person a published debarment list names (M3 §5). Replaced whole
 * on every refresh of its source, so a name a bank lifted leaves with the
 * next refresh. `name_key` is the transliterated, form-stripped key the
 * screening compares (`nameKey`).
 */
export const sanctionsEntries = pgTable(
  'sanctions_entries',
  {
    id: uuid().primaryKey().defaultRandom(),
    // The list it came from: `idb` (IDB open data, CC BY 4.0, cross-debarment included) or
    // `worldbank` (the Bank's own list, its short debarments included).
    source: text().notNull(),
    name: text().notNull(),
    nameKey: text().notNull(),
    aliases: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    entityKind: text(),
    nationality: text(),
    country: text(),
    // The bank that imposed it (IDB, World Bank, ADB… under cross-debarment).
    sanctionedBy: text(),
    practice: text(),
    fromDate: date({ mode: 'string' }),
    // Null while the sanction is ongoing.
    untilDate: date({ mode: 'string' }),
    fetchedAt: timestamptz().notNull(),
  },
  (t) => [index('sanctions_entries_source_idx').on(t.source)],
);

export interface StoredScreeningMatch {
  readonly entryId: string;
  readonly name: string;
  readonly matchedName: string;
  readonly score: number;
  readonly source: string;
  readonly sanctionedBy: string | null;
  readonly nationality: string | null;
  readonly until: string | null;
}

/**
 * The latest screening of an organization's names against every list. A
 * possible match is for a person to review, never a finding: no verdict and
 * no gate ever reads it as "debarred".
 */
export const sanctionsScreenings = pgTable(
  'sanctions_screenings',
  {
    organizationId: text()
      .primaryKey()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    result: text().$type<ScreeningResult>().notNull(),
    matches: jsonb()
      .$type<StoredScreeningMatch[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    sources: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    names: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    checkedAt: timestamptz().notNull(),
  },
  (t) => [check('sanctions_screenings_result', sql`${t.result} in ('no_match', 'possible_match')`)],
);
