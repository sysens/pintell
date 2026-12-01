import { sql } from 'drizzle-orm';
import { check, index, integer, numeric, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { createdAt, descending } from './columns.js';
import { aiCallStatusEnum, aiFeatureEnum } from './enums.js';

/**
 * One row per model call the API or a worker made, whatever it was for and
 * whether it worked: the operator's view of what AI is doing and costing
 * (console "AI usage"). Written beside the call, never read to decide
 * anything — extraction runs and organization quotas keep their own books.
 * The model is the id the answer named; a call that never reached a model
 * keeps the requested id. Rows written through the retired model gateway carry
 * its prefix (`cleanapis.com/claude-sonnet-5`).
 */
export const aiCalls = pgTable(
  'ai_calls',
  {
    id: uuid().primaryKey().defaultRandom(),
    feature: aiFeatureEnum().notNull(),
    model: text().notNull(),
    status: aiCallStatusEnum().notNull(),
    /** A failure reason (`rate_limited`, `server_error`, `max_tokens`…); null when ok. */
    failure: text(),
    /** The provider's own words about a failure, cut to 500 characters. */
    detail: text(),
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    cacheReadTokens: integer().notNull().default(0),
    cacheWriteTokens: integer().notNull().default(0),
    costUsd: numeric({ precision: 12, scale: 6 }).notNull().default('0'),
    durationMs: integer().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('ai_calls_created_at_idx').on(descending(t.createdAt)),
    index('ai_calls_feature_created_at_idx').on(t.feature, descending(t.createdAt)),
    check(
      'ai_calls_failure_iff_failed',
      sql`(${t.status} = 'failed') = (${t.failure} is not null)`,
    ),
    check(
      'ai_calls_counts_non_negative',
      sql`${t.inputTokens} >= 0 and ${t.outputTokens} >= 0 and ${t.durationMs} >= 0`,
    ),
  ],
);
