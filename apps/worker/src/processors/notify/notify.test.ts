import type { JsonObject, TenderFilters } from '@pintell/contracts';
import type { DigestFrequency } from '@pintell/jobs';
import { TelegramNotifier } from '@pintell/server-kit';
import { describe, expect, it } from 'vitest';

import { FixedClock, testContext, testSettings } from '../../testing/fakes.js';
import { reminderRows } from './deadline-reminder.handler.js';
import {
  consoleLink,
  OperatorNewOrganizationHandler,
  type OrganizationForReview,
  OrganizationStore,
  reviewNotice,
} from './operator-new-organization.handler.js';
import { digestWindow, SavedSearchDigestHandler } from './saved-search-digest.handler.js';
import { type DueSearch, type Matches, SavedSearchStore } from './saved-search-store.js';

const now = new Date('2026-09-24T03:00:00.000Z');

function search(overrides: Partial<DueSearch> = {}): DueSearch {
  return {
    id: 'a1b2c3',
    userId: 'user_1',
    organizationId: 'org_1',
    name: 'Uzbek consulting',
    filters: { country: ['Uzbekistan'], category: ['consulting'] },
    lastNotifiedAt: new Date('2026-09-23T03:00:00.000Z'),
    createdAt: new Date('2026-09-01T00:00:00.000Z'),
    ...overrides,
  };
}

class MemorySearches extends SavedSearchStore {
  readonly windows: { filters: TenderFilters; since: Date; until: Date }[] = [];
  readonly delivered: {
    id: string;
    until: Date;
    notification: { type: string; payload: JsonObject } | null;
  }[] = [];

  constructor(
    private readonly searches: DueSearch[],
    private readonly found: Matches,
  ) {
    super();
  }

  due(_frequency: DigestFrequency, afterId: string | null): Promise<DueSearch[]> {
    return Promise.resolve(afterId === null ? this.searches : []);
  }

  matches(filters: TenderFilters, since: Date, until: Date): Promise<Matches> {
    this.windows.push({ filters, since, until });
    return Promise.resolve(this.found);
  }

  deliver(
    due: DueSearch,
    until: Date,
    notification: { readonly type: string; readonly payload: JsonObject } | null,
  ): Promise<boolean> {
    this.delivered.push({ id: due.id, until, notification });
    return Promise.resolve(true);
  }
}

describe('saved-search digest', () => {
  it('covers the notices mirrored since the last digest, or since the search was saved', () => {
    expect(digestWindow(search(), now)).toEqual({
      since: new Date('2026-09-23T03:00:00.000Z'),
      until: now,
    });
    expect(digestWindow(search({ lastNotifiedAt: null }), now).since).toEqual(
      new Date('2026-09-01T00:00:00.000Z'),
    );
  });

  it('notifies with the count and the newest ids, and advances the mark', async () => {
    const store = new MemorySearches([search()], { count: 12, noticeIds: ['OP3', 'OP2', 'OP1'] });
    const handler = new SavedSearchDigestHandler(store, new FixedClock(now));
    const result = await handler.handle({ frequency: 'daily' }, testContext({ queue: 'notify' }));
    expect(store.windows[0]?.filters).toMatchObject({
      country: ['Uzbekistan'],
      category: ['consulting'],
    });
    expect(store.delivered).toEqual([
      {
        id: 'a1b2c3',
        until: now,
        notification: {
          type: 'saved_search_match',
          payload: {
            savedSearchId: 'a1b2c3',
            savedSearchName: 'Uzbek consulting',
            matches: 12,
            noticeIds: ['OP3', 'OP2', 'OP1'],
          },
        },
      },
    ]);
    expect(result).toEqual({ frequency: 'daily', searches: 1, notified: 1, invalid: 0, raced: 0 });
  });

  it('advances the mark without a notification when nothing matched', async () => {
    const store = new MemorySearches([search()], { count: 0, noticeIds: [] });
    await new SavedSearchDigestHandler(store, new FixedClock(now)).handle(
      { frequency: 'weekly' },
      testContext(),
    );
    expect(store.delivered).toEqual([{ id: 'a1b2c3', until: now, notification: null }]);
  });

  it('skips a search whose stored filters no longer validate, keeping its mark', async () => {
    const store = new MemorySearches([search({ filters: { stage: ['someday'] } })], {
      count: 5,
      noticeIds: [],
    });
    const result = await new SavedSearchDigestHandler(store, new FixedClock(now)).handle(
      { frequency: 'daily' },
      testContext(),
    );
    expect(result).toMatchObject({ invalid: 1, notified: 0 });
    expect(store.delivered).toEqual([]);
  });
});

describe('deadline reminders', () => {
  it('tells every member of each organization once per tender', () => {
    const deadlineAt = new Date('2026-09-26T12:00:00.000Z');
    const rows = reminderRows(
      [
        { organizationId: 'org_1', noticeId: 'OP1', title: 'Road supervision', deadlineAt },
        { organizationId: 'org_2', noticeId: 'OP1', title: null, deadlineAt },
      ],
      [
        { organizationId: 'org_1', userId: 'user_a' },
        { organizationId: 'org_1', userId: 'user_b' },
      ],
      now,
    );
    expect(rows).toEqual([
      {
        userId: 'user_a',
        organizationId: 'org_1',
        type: 'deadline_reminder',
        payload: {
          noticeId: 'OP1',
          title: 'Road supervision',
          deadlineAt: '2026-09-26T12:00:00.000Z',
        },
      },
      {
        userId: 'user_b',
        organizationId: 'org_1',
        type: 'deadline_reminder',
        payload: {
          noticeId: 'OP1',
          title: 'Road supervision',
          deadlineAt: '2026-09-26T12:00:00.000Z',
        },
      },
    ]);
  });
});

class MemoryOrganizations extends OrganizationStore {
  constructor(private readonly organization: OrganizationForReview | null) {
    super();
  }

  forReview(): Promise<OrganizationForReview | null> {
    return Promise.resolve(this.organization);
  }
}

describe('operator notice', () => {
  const organization: OrganizationForReview = {
    id: 'org_2abc',
    name: 'Pearl Construction',
    kind: 'firm',
    status: 'pending',
    createdAt: new Date('2026-09-24T07:30:00.000Z'),
    registrant: { fullName: 'Jane Doe', email: 'jane@pearl.test', phone: null },
  };

  it('links the console page of the organization', () => {
    expect(consoleLink('https://console.pintell.test/', 'org_2abc')).toBe(
      'https://console.pintell.test/organizations/org_2abc',
    );
    expect(consoleLink(null, 'org_2abc')).toBeNull();
    expect(reviewNotice(organization, 'https://console.pintell.test')).toMatchObject({
      organizationName: 'Pearl Construction',
      organizationKind: 'Firm',
      createdBy: { name: 'Jane Doe', email: 'jane@pearl.test' },
      consoleUrl: 'https://console.pintell.test/organizations/org_2abc',
    });
  });

  it('succeeds without sending when Telegram is not configured', async () => {
    const handler = new OperatorNewOrganizationHandler(
      new MemoryOrganizations(organization),
      new TelegramNotifier({}),
      testSettings(),
    );
    await expect(handler.handle({ organizationId: 'org_2abc' }, testContext())).resolves.toEqual({
      sent: false,
      reason: 'not_configured',
    });
  });

  it('sends the formatted notice, and nothing for an organization already reviewed', async () => {
    const sent: string[] = [];
    const telegram = new TelegramNotifier({
      botToken: '123456:abcdefghijklmnopqrstuvwxyz0123456789',
      channelId: '@pintell_ops',
      fetch: (_url, init) => {
        sent.push(typeof init.body === 'string' ? init.body : '');
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      },
    });
    const pending = new OperatorNewOrganizationHandler(
      new MemoryOrganizations(organization),
      telegram,
      testSettings(),
    );
    await expect(pending.handle({ organizationId: 'org_2abc' }, testContext())).resolves.toEqual({
      sent: true,
    });
    expect(sent[0]).toContain('Pearl Construction');
    const reviewed = new OperatorNewOrganizationHandler(
      new MemoryOrganizations({ ...organization, status: 'confirmed' }),
      telegram,
      testSettings(),
    );
    await expect(
      reviewed.handle({ organizationId: 'org_2abc' }, testContext()),
    ).resolves.toMatchObject({
      sent: false,
      reason: 'already_reviewed',
    });
    expect(sent).toHaveLength(1);
  });
});
