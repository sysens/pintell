import { boolean, index, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

import { organizations } from './accounts.js';
import { createdAt } from './columns.js';

/**
 * Whether one of an organization's projects is the similar work one criterion
 * asks for, as the AI similarity check judged it (M3 §4.3). Keyed by the
 * record's fingerprint, so editing the project asks again; keyed by the
 * criterion, never the row, so a re-read of the tender keeps it. Only a "yes"
 * ever reaches a verdict, and only in the firm's favour.
 */
export const similarityJudgements = pgTable(
  'similarity_judgements',
  {
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    criterionId: text().notNull(),
    // `recordFingerprint` of the project as it was judged.
    recordFingerprint: text().notNull(),
    similar: boolean().notNull(),
    reason: text().notNull(),
    model: text(),
    promptVersion: text(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.criterionId, t.recordFingerprint] }),
    // The daily allowance counts one organization's judgements of the day.
    index('similarity_judgements_organization_day_idx').on(t.organizationId, t.createdAt),
  ],
);
