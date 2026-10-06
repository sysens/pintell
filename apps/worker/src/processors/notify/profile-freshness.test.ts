import type { VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { FixedClock } from '../../testing/fakes.js';
import { type ReminderRow, ReminderStore } from './deadline-reminder.handler.js';
import {
  type FreshnessCandidate,
  freshnessRows,
  FreshnessStore,
  ProfileFreshnessHandler,
} from './profile-freshness.handler.js';

const now = new Date('2026-10-05T03:40:00.000Z');

const stale: VendorCapability = {
  scalars: {},
  collections: {
    registrations: [{ system: 'ADB_CMS', status: 'active', checked_at: '2026-07-01' }],
    certificates: [{ code: 'iso_9001', valid_until_year: 2025 }],
  },
};
const current: VendorCapability = {
  scalars: {},
  collections: {
    registrations: [{ system: 'ADB_CMS', status: 'active', checked_at: '2026-10-01' }],
  },
};

const members = [
  { organizationId: 'org_1', userId: 'user_1' },
  { organizationId: 'org_1', userId: 'user_2' },
  { organizationId: 'org_2', userId: 'user_3' },
];

describe('freshnessRows', () => {
  it('tells every member of a firm what its profile lets lapse, and no one else', () => {
    const rows = freshnessRows(
      [
        { organizationId: 'org_1', capability: stale },
        { organizationId: 'org_2', capability: current },
      ],
      members,
      now,
    );
    expect(rows.map((row) => row.userId)).toEqual(['user_1', 'user_2']);
    expect(rows[0]).toMatchObject({
      type: 'profile_freshness',
      payload: {
        items: [
          { kind: 'registration_check', subject: 'ADB_CMS' },
          { kind: 'certificate_expired', subject: 'iso_9001' },
        ],
      },
    });
  });
});

class MemoryFreshness extends FreshnessStore {
  since: Date | null = null;
  constructor(private readonly rows: FreshnessCandidate[]) {
    super();
  }
  candidates(since: Date): Promise<FreshnessCandidate[]> {
    this.since = since;
    return Promise.resolve(this.rows);
  }
}

class MemoryReminders extends ReminderStore {
  readonly inserted: ReminderRow[] = [];
  due(): Promise<never[]> {
    return Promise.resolve([]);
  }
  members(): Promise<{ organizationId: string; userId: string }[]> {
    return Promise.resolve(members);
  }
  insert(rows: readonly ReminderRow[]): Promise<void> {
    this.inserted.push(...rows);
    return Promise.resolve();
  }
}

describe('ProfileFreshnessHandler', () => {
  it('reminds at most weekly and reports what it sent', async () => {
    const store = new MemoryFreshness([{ organizationId: 'org_1', capability: stale }]);
    const reminders = new MemoryReminders();
    const handler = new ProfileFreshnessHandler(store, reminders, new FixedClock(now));
    await expect(handler.handle()).resolves.toEqual({ organizations: 1, notifications: 2 });
    expect(store.since?.toISOString()).toBe('2026-09-29T03:40:00.000Z');
    expect(reminders.inserted).toHaveLength(2);
  });
});
