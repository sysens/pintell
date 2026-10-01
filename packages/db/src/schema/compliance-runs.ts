import type { JsonObject } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  uuid,
} from 'drizzle-orm/pg-core';

import { organizations } from './accounts.js';
import { createdAt, descending, timestamptz, updatedAt } from './columns.js';
import { documents } from './documents.js';
import { extractionLayerEnum, extractionRunPurposeEnum, extractionRunStatusEnum } from './enums.js';
import { notices } from './tenders.js';

/**
 * One pass of the extraction stack over one notice (or one private upload).
 *
 * A run keeps its own layers, model, prompt version and cost even after a
 * later run supersedes it: the per-layer ablation (recall, grounding rate,
 * cost, latency by layer set × model tier, legacy D6) is only defensible from
 * numbers recorded when the run happened.
 */
export const extractionRuns = pgTable(
  'extraction_runs',
  {
    id: uuid().primaryKey().defaultRandom(),
    noticeId: text()
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    documentId: uuid().references(() => documents.id, { onDelete: 'set null' }),
    // Set when the run read a private upload; the run and its rows then belong
    // to that organization only.
    ownerOrganizationId: text().references(() => organizations.id, { onDelete: 'cascade' }),
    // In order of application — the order is part of what the ablation measures.
    layers: extractionLayerEnum().array().notNull(),
    // A summary call is recorded for its cost, never as the notice's latest extraction.
    purpose: extractionRunPurposeEnum().notNull().default('extraction'),
    // Null when no model was involved (L1 alone is deterministic).
    model: text(),
    promptVersion: text(),
    status: extractionRunStatusEnum().notNull().default('running'),
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    cacheReadTokens: integer().notNull().default(0),
    cacheWriteTokens: integer().notNull().default(0),
    // Six decimals: one small-model extraction costs a fraction of a cent, and
    // the ablation compares tiers whose costs differ by 20×.
    costUsd: numeric({ precision: 12, scale: 6 }).notNull().default('0'),
    durationMs: integer(),
    error: text(),
    stats: jsonb().$type<JsonObject>().notNull().default({}),
    createdAt: createdAt(),
    finishedAt: timestamptz(),
  },
  (t) => [
    index('extraction_runs_notice_created_idx').on(t.noticeId, descending(t.createdAt)),
    index('extraction_runs_created_idx').on(descending(t.createdAt)),
    index('extraction_runs_document_idx')
      .on(t.documentId)
      .where(sql`${t.documentId} is not null`),
    index('extraction_runs_owner_idx')
      .on(t.ownerOrganizationId)
      .where(sql`${t.ownerOrganizationId} is not null`),
    // Runs that never finished (the console's "stalled" view).
    index('extraction_runs_running_idx')
      .on(t.createdAt)
      .where(sql`${t.status} = 'running'`),
    check('extraction_runs_layers_not_empty', sql`cardinality(${t.layers}) > 0`),
    check('extraction_runs_cost_non_negative', sql`${t.costUsd} >= 0`),
  ],
);

/**
 * The requirement-key vocabulary (rewrite decision R9). Canonical keys are
 * seeded from @pintell/contracts and offered to the model as an enum; a key the
 * list does not cover is stored as `other:<snake_case>` with
 * `is_canonical = false`, which is the queue operators review and promote from.
 */
export const requirementKeys = pgTable(
  'requirement_keys',
  {
    key: text().primaryKey(),
    labelEn: text().notNull(),
    labelUz: text().notNull(),
    labelRu: text().notNull(),
    description: text(),
    isCanonical: boolean().notNull().default(false),
    // An inactive key is no longer offered to the model; requirements already
    // filed under it keep it. The seed never resets it.
    active: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      'requirement_keys_key_format',
      sql`${t.key} ~ '^[a-z][a-z0-9_]{1,63}$' or ${t.key} ~ '^other:[a-z][a-z0-9_]{1,56}$'`,
    ),
    check(
      'requirement_keys_canonical_not_other',
      sql`not (${t.isCanonical} and ${t.key} like 'other:%')`,
    ),
  ],
);
