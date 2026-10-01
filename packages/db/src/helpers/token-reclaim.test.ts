import { drizzle } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';

import * as schema from '../schema/index.js';
import { buildReclaimStaleUpdate, STALE_RESERVATION_AGE_MS } from './token-reclaim.js';
import * as quota from './token-quota.js';

// Builds SQL without a connection; nothing here executes.
const db = drizzle.mock({ schema, casing: 'snake_case' });

describe('buildReclaimStaleUpdate', () => {
  const heldSince = new Date('2026-09-24T06:00:00.000Z');

  it('deletes only holds taken before the cut-off, whatever the row saw since', () => {
    const query = buildReclaimStaleUpdate(db, heldSince).toSQL();
    expect(query.sql).toMatch(
      /^with "stale" as \(delete from "token_reservations" where "token_reservations"\."created_at" < \$1 returning "organization_id", "period", "tokens"\)/,
    );
    expect(query.sql).not.toContain('"token_usage"."updated_at" <');
    expect(query.params[0]).toBe(heldSince.toISOString());
  });

  it('takes exactly the sum of the deleted holds off each organization and period', () => {
    const query = buildReclaimStaleUpdate(db, heldSince).toSQL();
    expect(query.sql).toContain(
      '"totals" as (select "organization_id", "period", sum("tokens") as "freed", count(*) as "holds" ' +
        'from "stale" group by "stale"."organization_id", "stale"."period")',
    );
    expect(query.sql).toContain(
      'update "token_usage" set "reserved_tokens" = greatest("token_usage"."reserved_tokens" - "freed", 0)',
    );
    expect(query.sql).toContain(
      'from "totals" where ("token_usage"."organization_id" = "totals"."organization_id" ' +
        'and "token_usage"."period" = "totals"."period")',
    );
  });

  it('reports what each organization and period got back', () => {
    const query = buildReclaimStaleUpdate(db, heldSince).toSQL();
    expect(query.sql).toMatch(
      /returning "token_usage"\."organization_id", "token_usage"\."period", "freed", "holds"$/,
    );
  });

  it('refuses an invalid cut-off and keeps a safe age above any model call', () => {
    expect(() => buildReclaimStaleUpdate(db, new Date('nope'))).toThrow(RangeError);
    expect(STALE_RESERVATION_AGE_MS).toBeGreaterThanOrEqual(60 * 60 * 1000);
  });

  it('stays reachable where the quota helpers are imported from', () => {
    expect(quota.reclaimStaleReservations).toBeTypeOf('function');
    expect(quota.STALE_RESERVATION_AGE_MS).toBe(STALE_RESERVATION_AGE_MS);
  });
});
