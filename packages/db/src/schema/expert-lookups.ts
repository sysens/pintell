import type {
  ExpertLookupEmail,
  ExpertLookupPosition,
  ExpertLookupProject,
} from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { organizations, users } from './accounts.js';
import { descending, timestamptz } from './columns.js';
import { experts } from './experts.js';

/**
 * What a lookup found about a directory expert's present work and contacts
 * (`lookup-expert`): the positions held now as the public profile states
 * them, the project of that work with its end date where a search found one,
 * and a work and a personal email. One row per expert, the latest lookup; a
 * later one replaces it. Shown to every member, whoever asked.
 *
 * The parts are stored whole as JSONB (validated with the contracts schemas
 * on write): they are written once by one lookup and always read together.
 * `organizationId` is who asked, which is whose daily allowance it counts
 * against; `costMicro` and `callIds` are the data gateway's own record of the
 * calls made, kept to reconcile its ledger with ours.
 */
export const expertLookups = pgTable(
  'expert_lookups',
  {
    expertId: uuid()
      .primaryKey()
      .references(() => experts.id, { onDelete: 'cascade' }),
    organizationId: text().references(() => organizations.id, { onDelete: 'set null' }),
    requestedByUserId: text().references(() => users.id, { onDelete: 'set null' }),
    positions: jsonb()
      .$type<ExpertLookupPosition[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    project: jsonb().$type<ExpertLookupProject>(),
    workEmail: jsonb().$type<ExpertLookupEmail>(),
    personalEmail: jsonb().$type<ExpertLookupEmail>(),
    // Micro-USD charged by the data gateway, and its ids of the calls.
    costMicro: integer().notNull().default(0),
    callIds: jsonb()
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    checkedAt: timestamptz().notNull(),
  },
  (t) => [
    // An organization's lookups of a day: its allowance's count.
    index('expert_lookups_organization_idx').on(t.organizationId, descending(t.checkedAt)),
    check('expert_lookups_cost_non_negative', sql`${t.costMicro} >= 0`),
  ],
);
