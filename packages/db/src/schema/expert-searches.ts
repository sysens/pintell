import type { ErrorCode, StoredSearchPosition } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';

import { organizations, users } from './accounts.js';
import { createdAt, descending, timestamptz, updatedAt } from './columns.js';
import { documents } from './documents.js';

/**
 * A tender document an organization uploaded to find experts for it: an REOI,
 * a Request for Proposals or Terms of Reference that belongs to no notice of
 * the catalogue. The document row holds the file and its text; this row holds
 * what the reading found.
 *
 * The positions are stored whole as JSONB (validated with the contracts
 * schema on write): they are written once by one reading and always read
 * together, and they are an organization's private data that nothing joins.
 */
export const expertSearches = pgTable(
  'expert_searches',
  {
    id: uuid().primaryKey().defaultRandom(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    documentId: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    createdByUserId: text().references(() => users.id, { onDelete: 'set null' }),
    // What the member sees in the list: the file's name without its extension.
    title: text().notNull(),
    // Null until the reading ends, one way or the other.
    readAt: timestamptz(),
    // Why the reading produced nothing; null for a search that was read.
    failureCode: text().$type<ErrorCode>(),
    positions: jsonb()
      .$type<StoredSearchPosition[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    // What the reading cost the organization's monthly budget.
    model: text(),
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('expert_searches_document_key').on(t.documentId),
    index('expert_searches_organization_idx').on(t.organizationId, descending(t.createdAt)),
    check(
      'expert_searches_tokens_non_negative',
      sql`${t.inputTokens} >= 0 and ${t.outputTokens} >= 0`,
    ),
  ],
);
