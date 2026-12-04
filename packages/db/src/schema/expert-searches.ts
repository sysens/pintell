import type {
  ErrorCode,
  ExpertEvidenceItem,
  GroupWeights,
  StoredPositionConfirmation,
  StoredSearchPosition,
} from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { organizations, users } from './accounts.js';
import { createdAt, descending, timestamptz, updatedAt } from './columns.js';
import { documents } from './documents.js';
import { experts } from './experts.js';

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
    // What members confirmed or corrected of each position's requirements, by
    // position id (`p1`, `p2`, …); validated with the contracts schema on write.
    confirmations: jsonb()
      .$type<Record<string, StoredPositionConfirmation>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    // The Data Sheet's weights of the three sub-criteria experts are scored on; null where none are stated.
    groupWeights: jsonb().$type<GroupWeights>(),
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

/**
 * What a model found in one directory profile for one position of a search:
 * the evidence check a member asked for (`check-expert-evidence`). One row per
 * search, position and expert; a later check of the same expert replaces it.
 *
 * `positionId` is the position's place in the search's stored positions
 * (`p1`, `p2`, …), which are JSONB and have no row to reference.
 * `requirementsKey` says which wording of the requirements the check answers:
 * after a re-reading that changes them, the row stays but is not shown.
 * The items are stored whole (validated with the contracts schema on write):
 * they are written once and always read together. The model's outcomes are
 * kept, never a score: the score is computed from them when the search is shown.
 */
export const expertSearchEvidence = pgTable(
  'expert_search_evidence',
  {
    searchId: uuid()
      .notNull()
      .references(() => expertSearches.id, { onDelete: 'cascade' }),
    positionId: text().notNull(),
    expertId: uuid()
      .notNull()
      .references(() => experts.id, { onDelete: 'cascade' }),
    requirementsKey: text().notNull(),
    items: jsonb().$type<ExpertEvidenceItem[]>().notNull(),
    // The model that read the profile and the prompt it was given.
    model: text().notNull(),
    promptVersion: text().notNull(),
    // When the profile was read; also what the organization's daily allowance counts.
    checkedAt: timestamptz().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.searchId, t.positionId, t.expertId] }),
    // Removing an expert from the directory removes its checks.
    index('expert_search_evidence_expert_idx').on(t.expertId),
    check('expert_search_evidence_position_id', sql`${t.positionId} ~ '^p[0-9]{1,4}$'`),
  ],
);
