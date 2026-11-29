import { drizzle } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';

import * as schema from '../schema/index.js';
import { auditLog, notifications } from '../schema/index.js';
import { afterCursor, exactInstant, isExactInstant } from './keyset.js';

const db = drizzle.mock({ schema, casing: 'snake_case' });

describe('afterCursor', () => {
  it('compares the row with the cursor in one condition, the instant bound as text', () => {
    const cursor = {
      at: '2031-05-10T10:00:00.123456Z',
      id: '0199f3c2-7a3e-7cc1-9a51-2b7f3b1a4d11',
    };
    const query = db
      .select({ id: notifications.id })
      .from(notifications)
      .where(afterCursor(notifications.createdAt, notifications.id, cursor))
      .toSQL();
    expect(query.sql).toContain(
      '("notifications"."created_at", "notifications"."id") < ($1::timestamptz, $2::uuid)',
    );
    // A `Date` among the parameters is what the driver cannot send.
    expect(query.params).toEqual([cursor.at, cursor.id]);
  });

  it('casts the id to its own column type', () => {
    const query = db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(afterCursor(auditLog.createdAt, auditLog.id, { at: '2031-05-10T10:00:00Z', id: '42' }))
      .toSQL();
    expect(query.sql).toContain('< ($1::timestamptz, $2::bigint)');
  });
});

describe('exactInstant', () => {
  it('prints the column in UTC with its microseconds', () => {
    const query = db
      .select({ at: exactInstant(notifications.createdAt) })
      .from(notifications)
      .toSQL();
    expect(query.sql).toContain(
      `to_char("created_at" at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    );
  });
});

describe('isExactInstant', () => {
  it('takes what the database prints and what toISOString prints', () => {
    expect(
      [
        '2026-11-29T01:13:00.570181Z',
        '2026-11-29T01:13:00.570Z',
        '2026-11-29T01:13:00Z',
        '2024-02-29T23:59:59.999999Z',
        '0001-01-01T00:00:00Z',
      ].filter((text) => !isExactInstant(text)),
    ).toEqual([]);
  });

  it('refuses anything PostgreSQL would refuse or read differently', () => {
    expect(
      [
        '',
        '2026-11-29',
        '2026-11-29 01:13:00Z',
        '2026-11-29T01:13:00.570181',
        '2026-11-29T01:13:00.570181+05:00',
        '2026-11-29T01:13:00.5701811Z',
        '2026-02-30T00:00:00Z',
        '2023-02-29T00:00:00Z',
        '2026-13-01T00:00:00Z',
        '2026-11-29T24:00:00Z',
        '2026-11-29T01:13:60Z',
        '0000-01-01T00:00:00Z',
        "2026-11-29T01:13:00Z'; select 1; --",
      ].filter(isExactInstant),
    ).toEqual([]);
  });
});
