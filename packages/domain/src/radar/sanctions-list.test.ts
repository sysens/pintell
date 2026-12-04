import { describe, expect, it } from 'vitest';

import { listConfirmedAt, listFreshness, newestPerListing } from './sanctions-list.js';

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
    const rows = [
      { source: 'idb', fetchedAt: new Date('2026-11-15T02:28:01Z') },
      { source: 'idb', fetchedAt: rowsAt },
    ];
    const caughtUp = new Date('2026-12-01T16:57:00Z');
    expect(listConfirmedAt(rows, { cursorMode: 'write', caughtUpAt: caughtUp })).toEqual(caughtUp);
    expect(listConfirmedAt(rows, { cursorMode: 'shadow', caughtUpAt: caughtUp })).toEqual(rowsAt);
    expect(listConfirmedAt(rows, null)).toEqual(rowsAt);
    expect(listConfirmedAt([], { cursorMode: 'write', caughtUpAt: caughtUp })).toBeNull();
  });

  it('dates each list by its own rows: a fresh list never hides one whose refresh stopped', () => {
    const idb = { source: 'idb', fetchedAt: new Date('2026-12-04T06:00:00Z') };
    const bank = { source: 'worldbank', fetchedAt: new Date('2026-11-10T06:00:00Z') };
    expect(listConfirmedAt([idb, bank], null)).toEqual(bank.fetchedAt);
    expect(
      listFreshness(listConfirmedAt([idb, bank], null)?.toISOString() ?? null, '2026-12-04'),
    ).toMatchObject({ stale: true });
    const caughtUp = new Date('2026-12-04T12:00:00Z');
    expect(listConfirmedAt([idb, bank], { cursorMode: 'write', caughtUpAt: caughtUp })).toEqual(
      caughtUp,
    );
  });

  it('screens against a list for fourteen calendar days after its UTC date, then stops', () => {
    const confirmed = '2026-11-17T23:59:00.000Z';
    expect(listFreshness(confirmed, '2026-11-17')).toEqual({
      ageDays: 0,
      daysLeft: 14,
      stopsOn: '2026-12-02',
      stale: false,
    });
    expect(listFreshness(confirmed, '2026-12-01')).toMatchObject({ daysLeft: 0, stale: false });
    expect(listFreshness(confirmed, '2026-12-02')).toMatchObject({ daysLeft: -1, stale: true });
    expect(listFreshness(null, '2026-12-02')).toBeNull();
    expect(listFreshness('not a date', '2026-12-02')).toBeNull();
  });
});
