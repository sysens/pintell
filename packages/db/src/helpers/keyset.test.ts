import { drizzle } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';

import * as schema from '../schema/index.js';
import { notifications } from '../schema/index.js';
import { afterCursor } from './keyset.js';

const db = drizzle.mock({ schema, casing: 'snake_case' });

describe('afterCursor', () => {
  it('compares the row with the cursor in one condition, the instant bound as ISO text', () => {
    const id = '0199f3c2-7a3e-7cc1-9a51-2b7f3b1a4d11';
    const query = db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        afterCursor(notifications.createdAt, notifications.id, {
          at: new Date('2031-05-10T10:00:00.123Z'),
          id,
        }),
      )
      .toSQL();
    expect(query.sql).toContain(
      '("notifications"."created_at", "notifications"."id") < ($1::timestamptz, $2::uuid)',
    );
    // A `Date` among the parameters is what the driver cannot send.
    expect(query.params).toEqual(['2031-05-10T10:00:00.123Z', id]);
  });
});
