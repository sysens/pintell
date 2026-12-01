import type { Notification } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { parseTenderQuery } from '@/lib/tenders/filters';

import { notificationHref } from './notification-href';

const base = { id: 'n1', readAt: null, createdAt: '2026-09-24T08:00:00.000Z' };

function match(noticeIds: string[]): Notification {
  return {
    ...base,
    kind: 'saved_search_match',
    data: { savedSearchId: 's1', savedSearchName: 'Audits', matches: 12, noticeIds },
  };
}

function searchOf(href: string | null): Record<string, string | string[]> {
  const params: Record<string, string | string[]> = {};
  const search = new URLSearchParams(href?.split('?')[1] ?? '');
  for (const key of new Set(search.keys())) {
    params[key] = search.getAll(key);
  }
  return params;
}

describe('notificationHref', () => {
  it('opens exactly the matched tenders, in the archive so the feed hides none', () => {
    const href = notificationHref(match(['OP2', 'OP1']));
    expect(href).toBe('/tenders?focus=false&noticeId=OP1&noticeId=OP2');
    expect(parseTenderQuery(searchOf(href)).query).toMatchObject({
      focus: false,
      noticeId: ['OP1', 'OP2'],
    });
  });

  it('falls back to the saved searches when the payload lists no tender', () => {
    expect(notificationHref(match([]))).toBe('/saved-searches');
  });

  it('leads every other kind to the page it is about', () => {
    expect(
      notificationHref({
        ...base,
        kind: 'deadline_reminder',
        data: { noticeId: 'OP9', title: 'Audit', deadlineAt: '2026-10-01T12:00:00.000Z' },
      }),
    ).toBe('/tenders/OP9');
    expect(
      notificationHref({
        ...base,
        kind: 'organization_rejected',
        data: { note: null },
      }),
    ).toBeNull();
  });

  it('opens a tender flagged by the radar at its risk block', () => {
    const radar: Notification = {
      ...base,
      kind: 'radar_signal',
      data: { noticeId: 'OP00463901', title: 'Feasibility study', codes: ['submission_period'] },
    };
    expect(notificationHref(radar)).toBe('/tenders/OP00463901#radar');
  });
});
