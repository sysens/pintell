import { drizzle } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';

import * as schema from '../schema/index.js';
import {
  buildReleaseUpdate,
  buildReservationDelete,
  buildReservationInsert,
  buildReserveUpdate,
  buildSettleUpdate,
  resolveTokenLimit,
  usagePeriod,
} from './token-quota.js';

// Builds SQL without a connection; nothing here executes.
const db = drizzle.mock({ schema, casing: 'snake_case' });

const key = { organizationId: 'org_2abc', period: '2026-09' };
const policy = {
  defaultMonthlyTokens: 500_000,
  planLimits: { trial: 200_000, enterprise: 3_000_000 },
};
const RELEASED_HOLD =
  'with "released" as (delete from "token_reservations" where "token_reservations"."id" in ' +
  '(select "id" from "token_reservations" where ("token_reservations"."organization_id" = $1 ' +
  'and "token_reservations"."period" = $2 and "token_reservations"."tokens" = $3) ' +
  'order by "token_reservations"."created_at" asc limit $4 for update skip locked) returning "tokens")';
const FREED =
  '"reserved_tokens" = greatest("token_usage"."reserved_tokens" - ' +
  'coalesce((select sum("released"."tokens") from "released"), 0), 0)';

describe('usagePeriod', () => {
  it('is the UTC calendar month', () => {
    expect(usagePeriod(new Date('2026-09-30T23:59:59.999Z'))).toBe('2026-09');
    expect(usagePeriod(new Date('2026-10-01T00:00:00.000Z'))).toBe('2026-10');
  });

  it('refuses an invalid date instead of producing "NaN-aN"', () => {
    expect(() => usagePeriod(new Date('not a date'))).toThrow(RangeError);
  });
});

describe('resolveTokenLimit', () => {
  it('prefers an explicit override, zero included', () => {
    expect(resolveTokenLimit({ plan: 'enterprise', tokenLimitOverride: 0 }, policy)).toBe(0);
    expect(resolveTokenLimit({ plan: 'trial', tokenLimitOverride: 750_000 }, policy)).toBe(750_000);
  });

  it('falls back to the plan limit, then to the policy default', () => {
    expect(resolveTokenLimit({ plan: 'trial', tokenLimitOverride: null }, policy)).toBe(200_000);
    expect(resolveTokenLimit({ plan: 'standard', tokenLimitOverride: null }, policy)).toBe(500_000);
  });
});

describe('buildReserveUpdate', () => {
  it('checks the limit and increments the reservation in one conditional UPDATE', () => {
    const query = buildReserveUpdate(db, { ...key, tokens: 4_000, limit: 200_000 }).toSQL();
    expect(query.sql).toMatch(
      /^update "token_usage" set "reserved_tokens" = "token_usage"\."reserved_tokens" \+ \$1/,
    );
    expect(query.sql).toContain(
      '"token_usage"."used_tokens" + "token_usage"."reserved_tokens" + $',
    );
    expect(query.sql).toMatch(/\+ \$\d+ <= \$\d+/);
    expect(query.sql).toContain('returning "used_tokens", "reserved_tokens"');
    expect(query.params).toEqual(expect.arrayContaining([4_000, 200_000, 'org_2abc', '2026-09']));
  });

  it('omits the limit condition when the caller enforces none', () => {
    const query = buildReserveUpdate(db, { ...key, tokens: 4_000, limit: null }).toSQL();
    expect(query.sql).not.toContain('<=');
  });

  it.each([
    { tokens: -1, limit: 10, period: '2026-09' },
    { tokens: 0, limit: 10, period: '2026-09' },
    { tokens: 1.5, limit: 10, period: '2026-09' },
    { tokens: 1, limit: -10, period: '2026-09' },
    { tokens: 1, limit: 10, period: '2026-13' },
    { tokens: 1, limit: 10, period: '202609' },
  ])('rejects invalid input before touching the database: %o', (input) => {
    const reservation = { organizationId: 'org_2abc', ...input };
    expect(() => buildReserveUpdate(db, reservation)).toThrow(RangeError);
    expect(() => buildReservationInsert(db, reservation)).toThrow(RangeError);
  });
});

describe('buildReservationInsert', () => {
  it('itemises the granted hold with its organization, period and size', () => {
    const query = buildReservationInsert(db, { ...key, tokens: 4_000, limit: 200_000 }).toSQL();
    expect(query.sql).toBe(
      'insert into "token_reservations" ("id", "organization_id", "period", "tokens", "created_at") ' +
        'values (default, $1, $2, $3, default)',
    );
    expect(query.params).toEqual(['org_2abc', '2026-09', 4_000]);
  });
});

describe('buildReservationDelete', () => {
  it('takes the oldest hold of the same size, skipping one another request holds', () => {
    const query = buildReservationDelete(db, { ...key, reserved: 4_000 }).toSQL();
    expect(`with "released" as (${query.sql})`).toBe(RELEASED_HOLD);
    expect(query.params).toEqual(['org_2abc', '2026-09', 4_000, 1]);
  });

  it('rejects a negative size or a malformed period', () => {
    expect(() => buildReservationDelete(db, { ...key, reserved: -1 })).toThrow(RangeError);
    expect(() => buildReservationDelete(db, { ...key, period: '2026-9', reserved: 1 })).toThrow(
      RangeError,
    );
  });
});

describe('buildSettleUpdate', () => {
  it('deletes the hold and frees exactly what it held in the same statement', () => {
    const query = buildSettleUpdate(db, {
      ...key,
      reserved: 4_000,
      inputTokens: 2_500,
      outputTokens: 700,
    }).toSQL();
    expect(query.sql.startsWith(`${RELEASED_HOLD} update "token_usage" set `)).toBe(true);
    expect(query.sql).toContain(FREED);
  });

  it('records real spend and counts the request, whether or not a hold was still there', () => {
    const query = buildSettleUpdate(db, {
      ...key,
      reserved: 4_000,
      inputTokens: 2_500,
      outputTokens: 700,
    }).toSQL();
    expect(query.sql).toMatch(/"used_tokens" = "token_usage"\."used_tokens" \+ \$\d+/);
    expect(query.sql).toMatch(/"requests" = "token_usage"\."requests" \+ 1/);
    expect(query.sql).toMatch(
      /where \("token_usage"\."organization_id" = \$\d+ and "token_usage"\."period" = \$\d+\)$/,
    );
    expect(query.params).toEqual(expect.arrayContaining([4_000, 3_200, 2_500, 700]));
  });

  it('rejects negative usage', () => {
    expect(() =>
      buildSettleUpdate(db, { ...key, reserved: 10, inputTokens: -1, outputTokens: 0 }),
    ).toThrow(RangeError);
  });
});

describe('buildReleaseUpdate', () => {
  it('frees the hold without recording spend or a request', () => {
    const query = buildReleaseUpdate(db, { ...key, reserved: 4_000 }).toSQL();
    expect(query.sql.startsWith(`${RELEASED_HOLD} update "token_usage" set ${FREED}`)).toBe(true);
    expect(query.sql).not.toContain('"used_tokens"');
    expect(query.sql).not.toContain('"requests"');
  });
});
