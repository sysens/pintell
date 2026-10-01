import { describe, expect, it } from 'vitest';

import { UpstreamParseError } from '../errors.js';
import { normaliseCountryName } from '../shared/text.js';
import { resolveRunStatus } from '../sync/run-stats.js';
import type { CountryContext } from '../types.js';
import { DETAIL, EMPTY_DETAIL, Mirror, ROWS, fakeCms } from './__fixtures__/fake-cms.js';

describe('walkAdbNotices', () => {
  it('creates a notice per listing row', async () => {
    const { cms, detailCalls } = fakeCms(ROWS, DETAIL);
    const stats = await new Mirror().sync(cms);

    expect(stats).toMatchObject({ created: 2, detailsFetched: 2, pagesFetched: 1 });
    expect(detailCalls).toEqual(['120545', '123835']);
  });

  it('opens no profile page on a second identical run', async () => {
    const mirror = new Mirror();
    await mirror.sync(fakeCms(ROWS, DETAIL).cms);
    const { cms, detailCalls } = fakeCms(ROWS, DETAIL);
    const stats = await mirror.sync(cms);

    expect(detailCalls).toEqual([]);
    expect(stats).toMatchObject({ unchanged: 2, created: 0, updated: 0 });
  });

  it('reopens only the notice whose deadline was extended', async () => {
    const mirror = new Mirror();
    await mirror.sync(fakeCms(ROWS, DETAIL).cms);
    const extended = ROWS.map((row, index) =>
      index === 0 ? { ...row, deadline: '30-Sep-2026 11:59 PM' } : row,
    );
    const { cms, detailCalls } = fakeCms(extended, DETAIL);
    const stats = await mirror.sync(cms);

    expect(detailCalls).toEqual(['120545']);
    expect(stats).toMatchObject({ updated: 1, unchanged: 1 });
    expect(mirror.rows.get('ADB-CSRN-120545')?.notice.deadlineDate).toBe('2026-09-30');
  });

  it('re-reads a stale profile although its row did not move', async () => {
    const mirror = new Mirror();
    await mirror.sync(fakeCms(ROWS, DETAIL).cms);
    mirror.age(new Date('2020-01-01T00:00:00Z'));
    const { cms, detailCalls } = fakeCms(ROWS, DETAIL);
    const stats = await mirror.sync(cms);

    expect(detailCalls.sort()).toEqual(['120545', '123835']);
    expect(stats.detailsRefreshed).toBe(2);
  });

  it('re-reads and re-maps every row when forced', async () => {
    const mirror = new Mirror();
    await mirror.sync(fakeCms(ROWS, EMPTY_DETAIL).cms);
    const stats = await mirror.sync(fakeCms(ROWS, DETAIL).cms, { refreshAll: true });

    expect(stats).toMatchObject({ updated: 2, detailsRefreshed: 2 });
    expect([...mirror.rows.keys()].map((id) => mirror.country(id))).toEqual(['Vanuatu', 'Vanuatu']);
  });

  it('treats a failed profile fetch as partial, not fatal', async () => {
    const stats = await new Mirror().sync(fakeCms(ROWS, DETAIL, { failDetails: ['120545'] }).cms);

    expect(stats).toMatchObject({ detailsFailed: 1, created: 1 });
    expect(resolveRunStatus(stats)).toBe('partial');
  });

  it('records a listing that cannot be read as a failed run', async () => {
    const stats = await new Mirror().sync(fakeCms(new Error('down'), DETAIL).cms);

    expect(stats).toMatchObject({ pagesFetched: 0, created: 0 });
    expect(resolveRunStatus(stats)).toBe('failed');
    expect(stats.errors[0]).toContain('listing page 1');
  });
});

describe('walkAdbNotices with the listing country filter', () => {
  const focus: CountryContext = {
    canonicalCountry: normaliseCountryName,
    focusCountries: new Set(['Uzbekistan', 'Azerbaijan']),
  };

  it('lets the filter decide the countries of new notices', async () => {
    const mirror = new Mirror();
    const assignments = { '120545': ['Regional', 'Uzbekistan'], '123835': ['Regional'] };
    const stats = await mirror.sync(fakeCms(ROWS, EMPTY_DETAIL, { assignments }).cms, {
      filter: true,
    });

    expect(mirror.country('ADB-CSRN-120545')).toBe('Uzbekistan');
    // "Regional" alone names no member country, whatever the page guesses.
    expect(mirror.country('ADB-CSRN-123835')).toBe('');
    expect(stats.countriesMapped).toBe(2);
  });

  it('reads neither the filters nor a profile on a tick where nothing moved', async () => {
    const mirror = new Mirror();
    const assignments = { '120545': ['Uzbekistan'], '123835': ['Vanuatu'] };
    await mirror.sync(fakeCms(ROWS, DETAIL, { assignments }).cms, { filter: true });
    const { cms, detailCalls, filterCalls } = fakeCms(ROWS, DETAIL, { assignments });
    const stats = await mirror.sync(cms, { filter: true });

    expect(filterCalls).toEqual([]);
    expect(detailCalls).toEqual([]);
    expect(stats).toMatchObject({ unchanged: 2, pagesFetched: 1, countriesMapped: 0 });
  });

  it('moves an unchanged notice, unread, when a new notice brings the filters', async () => {
    const mirror = new Mirror();
    await mirror.sync(fakeCms(ROWS.slice(0, 1), DETAIL).cms);
    const assignments = { '120545': ['Papua New Guinea', 'Uzbekistan'], '123835': ['Vanuatu'] };
    const { cms, detailCalls } = fakeCms(ROWS, DETAIL, { assignments });
    const stats = await mirror.sync(cms, { filter: true, countries: focus });

    expect(detailCalls).toEqual(['123835']);
    expect(stats).toMatchObject({ countriesCorrected: 1, created: 1, unchanged: 1 });
    expect(mirror.country('ADB-CSRN-120545')).toBe('Uzbekistan');
  });

  it('keeps the filed countries on a stale re-read, without walking the filters', async () => {
    const mirror = new Mirror();
    const assignments = { '120545': ['Uzbekistan'], '123835': ['Vanuatu'] };
    await mirror.sync(fakeCms(ROWS, DETAIL, { assignments }).cms, {
      filter: true,
      countries: focus,
    });
    mirror.age(new Date('2020-01-01T00:00:00Z'));
    const { cms, detailCalls, filterCalls } = fakeCms(ROWS, DETAIL, { assignments });
    await mirror.sync(cms, { filter: true, countries: focus });

    expect(filterCalls).toEqual([]);
    expect(detailCalls.sort()).toEqual(['120545', '123835']);
    // The profile says Vanuatu; the filter said Uzbekistan, and that stands.
    expect(mirror.country('ADB-CSRN-120545')).toBe('Uzbekistan');
  });

  it('falls back to the page when the filter is unreadable, and says so', async () => {
    const mirror = new Mirror();
    const assignments = new UpstreamParseError(
      'adb',
      'country filter',
      'filter shows 10, results held 9',
    );
    const stats = await mirror.sync(fakeCms(ROWS, DETAIL, { assignments }).cms, { filter: true });

    expect(stats.countryFilterFailed).toBe(true);
    expect(new Set([...mirror.rows.keys()].map((id) => mirror.country(id)))).toEqual(
      new Set(['Vanuatu']),
    );
    expect(resolveRunStatus(stats)).toBe('partial');
  });

  it('keeps every listed country, not only the one shown', async () => {
    const mirror = new Mirror();
    const assignments = {
      '120545': ['Regional', 'Azerbaijan', 'China', 'Uzbekistan'],
      '123835': ['Vanuatu'],
    };
    await mirror.sync(fakeCms(ROWS, EMPTY_DETAIL, { assignments }).cms, {
      filter: true,
      countries: focus,
    });

    const notice = mirror.rows.get('ADB-CSRN-120545')?.notice;
    expect(notice?.country).toBe('Azerbaijan');
    expect(notice?.countries).toEqual(['Azerbaijan', 'China', 'Uzbekistan']);
  });
});
