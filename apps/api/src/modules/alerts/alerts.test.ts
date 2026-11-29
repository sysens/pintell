import {
  createSavedSearchBodySchema,
  MAX_SAVED_SEARCHES,
  savedSearchSchema,
  type TenderFilters,
} from '@pintell/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { silentLog } from '../../common/logging/log-sink.js';
import { decodeCursor } from '../member/cursor.js';
import { STUB_DATABASE } from '../member/testing/stubs.js';
import { NotificationsRepository, type NotificationRow } from './notifications.repository.js';
import { NotificationsService, toNotification } from './notifications.service.js';
import {
  type SavedSearchRow,
  SavedSearchesRepository,
  type SavedSearchWrite,
} from './saved-searches.repository.js';
import { SavedSearchesService, storedFilters } from './saved-searches.service.js';
import { tenderFilterConditions } from '@pintell/db';
import { resolveTenderFilters } from '@pintell/domain/tenders';

const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'member',
};
const ID = '77777777-7777-4777-8777-777777777777';

class FakeSearches extends SavedSearchesRepository {
  rows: SavedSearchRow[] = [];
  count = 0;
  readonly scopes: [string, string][] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override list(userId: string, organizationId: string): Promise<SavedSearchRow[]> {
    this.scopes.push([userId, organizationId]);
    return Promise.resolve(this.rows);
  }

  override create(
    userId: string,
    organizationId: string,
    input: SavedSearchWrite,
    limit: number,
  ): Promise<SavedSearchRow | 'limit_reached'> {
    this.scopes.push([userId, organizationId]);
    if (this.count >= limit) {
      return Promise.resolve('limit_reached');
    }
    const now = new Date('2026-09-24T00:00:00Z');
    return Promise.resolve({
      id: ID,
      ...input,
      lastNotifiedAt: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  override update(): Promise<SavedSearchRow | null> {
    return Promise.resolve(null);
  }

  override countNew(): Promise<number> {
    return Promise.resolve(3);
  }
}

class FakeNotifications extends NotificationsRepository {
  marked: (readonly string[] | 'all')[] = [];
  rows: NotificationRow[] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override list(): Promise<NotificationRow[]> {
    return Promise.resolve(this.rows);
  }

  override markRead(_userId: string, ids: readonly string[] | 'all'): Promise<number> {
    this.marked.push(ids);
    return Promise.resolve(ids === 'all' ? 5 : ids.length);
  }

  override unreadCount(): Promise<number> {
    return Promise.resolve(0);
  }
}

describe('saved searches', () => {
  let repository: FakeSearches;
  let service: SavedSearchesService;

  beforeEach(() => {
    repository = new FakeSearches();
    service = new SavedSearchesService(repository, silentLog);
  });

  it('validates filters with the tender list schema and stores them parsed', () => {
    const body = createSavedSearchBodySchema.parse({
      name: 'Water in Central Asia',
      filters: { country: 'Uzbekistan', category: ['consulting'], hasDocuments: 'true' },
    });
    expect(body.frequency).toBe('daily');
    expect(storedFilters(body.filters)).toEqual({
      country: ['Uzbekistan'],
      category: ['consulting'],
      hasDocuments: true,
    });
    const reversed = createSavedSearchBodySchema.safeParse({
      name: 'Bad window',
      filters: { deadlineFrom: '2026-10-10', deadlineTo: '2026-10-01' },
    });
    expect(reversed.success).toBe(false);
  });

  it('creates within the per-user limit and refuses beyond it with 409', async () => {
    const body = createSavedSearchBodySchema.parse({
      name: 'Energy',
      filters: { category: 'construction' },
    });
    const created = savedSearchSchema.parse(await service.create(principal, 'org_1', body));
    expect(created.newMatches).toBe(3);
    expect(repository.scopes).toEqual([['user_1', 'org_1']]);
    repository.count = MAX_SAVED_SEARCHES;
    await expect(service.create(principal, 'org_1', body)).rejects.toMatchObject({
      code: 'conflict',
      status: 409,
    });
  });

  it('lists only searches whose stored filters still parse', async () => {
    const now = new Date('2026-09-24T00:00:00Z');
    repository.rows = [
      {
        id: ID,
        name: 'Ok',
        filters: { category: ['construction'] },
        frequency: 'weekly',
        lastNotifiedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'x',
        name: 'Old',
        filters: { category: ['no-such-category'] },
        frequency: 'daily',
        lastNotifiedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ];
    const listed = await service.list(principal, 'org_1');
    expect(listed.items.map((item) => item.id)).toEqual([ID]);
  });

  it('treats a non-UUID or foreign id as not found', async () => {
    await expect(
      service.update(principal, 'org_1', 'not-a-uuid', { name: 'x' }),
    ).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(service.update(principal, 'org_1', ID, { name: 'x' })).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('matches an unknown country group to nothing rather than to the archive', () => {
    const filters: TenderFilters = { countryGroup: 'atlantis' };
    const [condition] = tenderFilterConditions(resolveTenderFilters(filters), new Date());
    expect(condition === undefined ? '' : new PgDialect().sqlToQuery(condition).sql).toBe('false');
  });
});

describe('notifications', () => {
  const base: NotificationRow = {
    id: ID,
    type: 'deadline_reminder',
    payload: { noticeId: 'OP00001', title: 'Irrigation', deadlineAt: '2026-10-01T12:00:00.000Z' },
    readAt: null,
    createdAt: new Date('2026-09-24T00:00:00.570Z'),
    cursorAt: '2026-09-24T00:00:00.570181Z',
  };

  it('maps stored rows to the contract and leaves unknown kinds out', () => {
    expect(toNotification(base)).toMatchObject({
      kind: 'deadline_reminder',
      data: { noticeId: 'OP00001' },
    });
    expect(toNotification({ ...base, type: 'retired_kind' })).toBeNull();
    expect(toNotification({ ...base, payload: {} })).toBeNull();
  });

  it('points the next cursor at the last row shown, its instant exactly as stored', async () => {
    const repository = new FakeNotifications();
    repository.rows = [base, { ...base, id: '88888888-8888-4888-8888-888888888888' }];
    const page = await new NotificationsService(repository, silentLog).list('user_1', { limit: 1 });
    expect(page.items.map((item) => item.id)).toEqual([ID]);
    // Not `createdAt`: a `Date` has lost the microseconds the next page compares with.
    expect(decodeCursor(page.nextCursor ?? undefined)).toEqual({ at: base.cursorAt, id: ID });
  });

  it('marks only well-formed ids, or everything, for the signed-in user', async () => {
    const repository = new FakeNotifications();
    const service = new NotificationsService(repository, silentLog);
    expect(await service.markRead('user_1', { ids: [ID, 'nope'] })).toEqual({
      updated: 1,
      unreadCount: 0,
    });
    expect(await service.markRead('user_1', { all: true })).toEqual({ updated: 5, unreadCount: 0 });
    expect(repository.marked).toEqual([[ID], 'all']);
  });
});
