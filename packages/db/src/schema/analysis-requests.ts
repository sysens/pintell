import { boolean, index, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

import { organizations, users } from './accounts.js';
import { timestamptz } from './columns.js';
import { notices } from './tenders.js';

/**
 * An organization asked for a tender's compliance analysis (the model read of
 * its notice and documents). The read itself is public and shared: the first
 * request pays for it, later ones reuse it. A row is also standing interest —
 * a requested tender is read again when a new document arrives — and the
 * per-day request allowance is counted on `charged` rows.
 */
export const analysisRequests = pgTable(
  'analysis_requests',
  {
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    noticeId: text()
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    requestedByUserId: text().references(() => users.id, { onDelete: 'set null' }),
    // The request used one of the day's reads: the tender had no model read yet.
    charged: boolean().notNull().default(false),
    // When the allowance was spent; a repeat request never moves it.
    firstRequestedAt: timestamptz().notNull().defaultNow(),
    // The latest request: newer than the notice's latest run means "queued".
    requestedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.noticeId] }),
    index('analysis_requests_notice_idx').on(t.noticeId),
    index('analysis_requests_organization_day_idx').on(t.organizationId, t.firstRequestedAt),
  ],
);
