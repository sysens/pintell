import type { PartnerRelationship, VendorCapability } from '@pintell/contracts';
import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { organizations } from './accounts.js';
import { createdAt, updatedAt } from './columns.js';

/**
 * A firm an organization would bid with (M3 §2 `jv_partners`, §4.5), described
 * by the organization in its own profile's vocabulary so the engine can read
 * a joint venture of the two. Private to the organization: the partner itself
 * never sees it, and it is never matched against another organization's data.
 */
export const jvPartners = pgTable(
  'jv_partners',
  {
    id: uuid().primaryKey().defaultRandom(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    country: text(),
    relationship: text().$type<PartnerRelationship>().notNull(),
    capability: jsonb()
      .$type<VendorCapability>()
      .notNull()
      .default(sql`'{"scalars":{},"collections":{}}'::jsonb`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('jv_partners_organization_idx').on(t.organizationId, t.name),
    check(
      'jv_partners_relationship',
      sql`${t.relationship} in ('past_jv', 'prospective', 'subconsultant')`,
    ),
  ],
);
