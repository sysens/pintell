import { sql } from 'drizzle-orm';
import { check, index, numeric, pgTable, uuid } from 'drizzle-orm/pg-core';

import { timestamptz } from './columns.js';
import { aiFeatureEnum } from './enums.js';

/**
 * Public AI spend promised but not yet booked: what an extraction pass, a
 * summary call or a similarity judgement may still bill. A finished run books
 * its real cost in `extraction_runs.cost_usd` (the judge's in `ai_calls`) and
 * drops its hold in the same transaction, so the extraction ceilings are
 * checked against settled spend plus every live hold — concurrent jobs and
 * replicas can no longer each pass a check that only one of them fits.
 *
 * A hold grows before every model call its job makes, and `held_at` moves
 * with it; a hold left by a process that died is not counted once it is
 * older than any call could take, and the hourly reservation sweep deletes it.
 */
export const publicSpendHolds = pgTable(
  'public_spend_holds',
  {
    // Chosen by the holder, so the same id grows the hold call by call.
    id: uuid().primaryKey(),
    feature: aiFeatureEnum().notNull(),
    // Six decimals, like the costs it stands in for.
    amountUsd: numeric({ precision: 12, scale: 6 }).notNull(),
    // When the hold was taken or last grown: its age is the holder's silence.
    heldAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    // The ceiling check sums live holds; the sweep deletes the stale ones.
    index('public_spend_holds_held_at_idx').on(t.heldAt),
    check('public_spend_holds_amount_positive', sql`${t.amountUsd} > 0`),
  ],
);
