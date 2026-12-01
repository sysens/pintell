import { describe, expect, it } from 'vitest';

import { listConfirmedAt, newestPerListing } from './sanctions-list.js';

const row = (id: string, fetchedAt: string, overrides: { until?: string | null } = {}) => ({
  id,
  name: 'Royal Dizayn Loyiha (TIN No. 300898378)',
  nameKey: 'royal dizayn loyiha tin no 300898378',
  aliases: [],
  source: 'idb',
  sanctionedBy: 'WBG cross debarment',
  country: 'Uzbekistan',
  practice: 'Coercion',
  from: '2019-07-22',
  until: overrides.until ?? null,
  fetchedAt: new Date(fetchedAt),
});

describe('radar sanctions list', () => {
  it('keeps one row per listing, the newest copy (Pintell`s fetch and the feed`s)', () => {
    const own = row('own', '2026-11-15T02:28:01Z');
    const fed = row('fed', '2026-11-24T19:06:50Z');
    expect(newestPerListing([own, fed]).map((item) => item.id)).toEqual(['fed']);
    const corrected = row('fed-2', '2026-11-30T00:00:00Z', { until: '2027-01-01' });
    expect(newestPerListing([own, fed, corrected]).map((item) => item.id)).toEqual([
      'fed',
      'fed-2',
    ]);
  });

  it('dates the list from the mirror`s last full read while it writes, never from an empty list', () => {
    const rowsAt = new Date('2026-11-24T19:06:50Z');
    const rows = [{ fetchedAt: new Date('2026-11-15T02:28:01Z') }, { fetchedAt: rowsAt }];
    const caughtUp = new Date('2026-12-01T16:57:00Z');
    expect(listConfirmedAt(rows, { cursorMode: 'write', caughtUpAt: caughtUp })).toEqual(caughtUp);
    expect(listConfirmedAt(rows, { cursorMode: 'shadow', caughtUpAt: caughtUp })).toEqual(rowsAt);
    expect(listConfirmedAt(rows, null)).toEqual(rowsAt);
    expect(listConfirmedAt([], { cursorMode: 'write', caughtUpAt: caughtUp })).toBeNull();
  });
});
