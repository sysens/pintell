import { describe, expect, it } from 'vitest';

import { dayKey, groupByDay } from './notification-days';

const NOW = Date.parse('2026-09-25T10:00:00Z');

describe('groupByDay', () => {
  it('groups by the reader’s calendar day, newest first, labelling today and yesterday', () => {
    const items = [
      { id: 'a', createdAt: '2026-09-25T09:00:00Z' },
      { id: 'b', createdAt: '2026-09-24T20:30:00Z' },
      { id: 'c', createdAt: '2026-09-24T08:00:00Z' },
      { id: 'd', createdAt: '2026-09-20T08:00:00Z' },
    ];
    const groups = groupByDay(items, NOW, 'Asia/Tashkent');
    expect(
      groups.map((group) => [group.day, group.label, group.items.map((item) => item.id)]),
    ).toEqual([
      ['2026-09-25', 'today', ['a', 'b']],
      ['2026-09-24', 'yesterday', ['c']],
      ['2026-09-20', 'earlier', ['d']],
    ]);
  });

  it('reads the day in the given zone, not in UTC', () => {
    expect(dayKey('2026-09-24T20:30:00Z', 'Asia/Tashkent')).toBe('2026-09-25');
    expect(dayKey('2026-09-24T20:30:00Z', 'UTC')).toBe('2026-09-24');
  });

  it('returns no groups for an empty feed', () => {
    expect(groupByDay([], NOW, 'UTC')).toEqual([]);
  });
});
