import { MAX_PAGE } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  EMPTY_TENDER_QUERY,
  filtersHref,
  hasActiveFilters,
  parseTenderQuery,
  serializeTenderQuery,
  tendersHref,
  toFacetParams,
  toListParams,
  updateTenderQuery,
} from './filters';

describe('parseTenderQuery', () => {
  it('reads repeated keys as lists and single values as scalars', () => {
    const { query } = parseTenderQuery({
      q: '  road rehabilitation ',
      country: ['Uzbekistan', 'Tajikistan'],
      source: 'worldbank',
      stage: ['open', 'closed'],
      sort: 'deadline',
      page: '3',
    });
    expect(query.q).toBe('road rehabilitation');
    expect(query.country).toEqual(['Uzbekistan', 'Tajikistan']);
    expect(query.source).toEqual(['worldbank']);
    expect(query.stage).toEqual(['open', 'closed']);
    expect(query.sort).toBe('deadline');
    expect(query.page).toBe(3);
  });

  it('drops invalid values instead of failing the page', () => {
    const { query } = parseTenderQuery({
      source: ['worldbank', 'imf'],
      stage: 'lost',
      sort: 'random',
      deadlineFrom: '2026-13-45',
      page: 'two',
      hasDocuments: 'yes',
    });
    expect(query.source).toEqual(['worldbank']);
    expect(query.stage).toEqual([]);
    expect(query.sort).toBeUndefined();
    expect(query.deadlineFrom).toBeUndefined();
    expect(query.page).toBe(1);
    expect(query.hasDocuments).toBeUndefined();
  });

  it('removes duplicates and keeps the first of a repeated scalar', () => {
    const { query } = parseTenderQuery({
      category: ['it', 'it', 'supply'],
      q: ['first', 'second'],
    });
    expect(query.category).toEqual(['it', 'supply']);
    expect(query.q).toBe('first');
  });

  it('keeps consulting focus and bidder type only with the consulting sector', () => {
    expect(parseTenderQuery({ subcategory: 'audit', audience: 'firm' }).query).toMatchObject({
      subcategory: [],
      audience: undefined,
    });
    expect(
      parseTenderQuery({ category: 'consulting', subcategory: 'audit', audience: 'firm' }).query,
    ).toMatchObject({ subcategory: ['audit'], audience: 'firm' });
  });

  it('drops the end of a reversed date range', () => {
    const { query } = parseTenderQuery({ deadlineFrom: '2026-10-10', deadlineTo: '2026-10-01' });
    expect(query.deadlineFrom).toBe('2026-10-10');
    expect(query.deadlineTo).toBeUndefined();
  });

  it('caps the page depth and says so', () => {
    const parsed = parseTenderQuery({ page: String(MAX_PAGE + 5) });
    expect(parsed.query.page).toBe(MAX_PAGE);
    expect(parsed.pageCapped).toBe(true);
    expect(parseTenderQuery({ page: '2' }).pageCapped).toBe(false);
  });
});

describe('the feed and the archive', () => {
  it('opens the feed by default and the archive only on focus=false', () => {
    expect(parseTenderQuery({}).query.focus).toBe(true);
    expect(parseTenderQuery({ focus: 'true' }).query.focus).toBe(true);
    expect(parseTenderQuery({ focus: 'false' }).query.focus).toBe(false);
  });

  it('asks the API for the feed and leaves the archive unfiltered', () => {
    expect(toFacetParams(EMPTY_TENDER_QUERY).focus).toBe(true);
    expect(toFacetParams({ ...EMPTY_TENDER_QUERY, focus: false }).focus).toBeUndefined();
  });

  it('writes only the archive into the URL and never counts the mode as a filter', () => {
    expect(tendersHref(EMPTY_TENDER_QUERY)).toBe('/tenders');
    const archive = { ...EMPTY_TENDER_QUERY, focus: false };
    expect(tendersHref(archive)).toBe('/tenders?focus=false');
    expect(hasActiveFilters(archive)).toBe(false);
  });

  it('opens a saved filter set in the view it was saved from', () => {
    expect(filtersHref({ focus: true, country: ['Uzbekistan'] })).toBe(
      '/tenders?country=Uzbekistan',
    );
    expect(filtersHref({ q: 'audit' })).toBe('/tenders?focus=false&q=audit');
  });
});

describe('the named views and the sector filter', () => {
  it('reads a view in place of the feed, and keeps the URL to the view alone', () => {
    const { query } = parseTenderQuery({ view: 'forecasting', focus: 'true' });
    expect(query.view).toBe('forecasting');
    expect(query.focus).toBe(false);
    expect(tendersHref(query)).toBe('/tenders?view=forecasting');
    expect(hasActiveFilters(query)).toBe(false);
    expect(toFacetParams(query)).toMatchObject({ view: 'forecasting', focus: undefined });
  });

  it('drops an unknown view and an unknown sector', () => {
    const { query } = parseTenderQuery({ view: 'wishlist', sector: ['energy', 'mining'] });
    expect(query.view).toBeUndefined();
    expect(query.focus).toBe(true);
    expect(query.sector).toEqual(['energy']);
    expect(hasActiveFilters(query)).toBe(true);
  });

  it('opens a saved view where it was saved', () => {
    expect(filtersHref({ view: 'job_board', sector: ['health'] })).toBe(
      '/tenders?sector=health&view=job_board',
    );
  });
});

describe('the legacy filters', () => {
  it('reads project, deadline and status filters and drops a reversed financing range', () => {
    const { query } = parseTenderQuery({
      projectTeamLead: ' Ivanova ',
      projectAgency: 'Ministry of Energy',
      projectStatus: 'Active',
      projectAmountMin: '5000000',
      projectAmountMax: '1000',
      hasProject: 'true',
      hasDeadline: 'false',
      noticeStatus: 'Published',
      countryContains: 'k',
      noticeId: ['OP1', 'OP1', 'bad id'],
    });
    expect(query).toMatchObject({
      projectTeamLead: 'Ivanova',
      projectAgency: 'Ministry of Energy',
      projectStatus: 'Active',
      projectAmountMin: 5_000_000,
      projectAmountMax: undefined,
      hasProject: true,
      hasDeadline: false,
      noticeStatus: 'Published',
      countryContains: undefined,
      noticeId: ['OP1'],
    });
  });

  it('sends them to the API under its own names', () => {
    const query = updateTenderQuery(EMPTY_TENDER_QUERY, {
      projectAmountMin: 1000,
      hasDeadline: false,
      noticeId: ['OP1'],
    });
    expect(toListParams(query)).toMatchObject({
      projectAmountMin: 1000,
      hasDeadline: false,
      noticeId: ['OP1'],
    });
    expect(serializeTenderQuery(query)).toBe(
      'hasDeadline=false&noticeId=OP1&projectAmountMin=1000',
    );
  });
});

describe('serializeTenderQuery', () => {
  it('writes the API parameter names, sorted, with lists repeated', () => {
    const query = updateTenderQuery(EMPTY_TENDER_QUERY, {
      country: ['Uzbekistan', 'Kazakhstan'],
      stage: ['open'],
      q: 'bridge',
    });
    expect(serializeTenderQuery(query)).toBe(
      'country=Kazakhstan&country=Uzbekistan&q=bridge&stage=open',
    );
  });

  it('omits page 1 and empty filters', () => {
    expect(serializeTenderQuery(EMPTY_TENDER_QUERY)).toBe('');
    expect(tendersHref(EMPTY_TENDER_QUERY)).toBe('/tenders');
    expect(tendersHref({ ...EMPTY_TENDER_QUERY, page: 4 })).toBe('/tenders?page=4');
  });

  it('round-trips through the URL', () => {
    const original = updateTenderQuery(EMPTY_TENDER_QUERY, {
      q: 'school',
      category: ['consulting'],
      subcategory: ['engineering'],
      audience: 'individual',
      deadlineFrom: '2026-10-01',
      hasDocuments: true,
      sort: 'value',
    });
    const search = new URLSearchParams(serializeTenderQuery({ ...original, page: 2 }));
    const params: Record<string, string | string[]> = {};
    for (const key of new Set(search.keys())) {
      const values = search.getAll(key);
      params[key] = values.length === 1 ? (values[0] ?? '') : values;
    }
    expect(parseTenderQuery(params).query).toEqual({ ...original, page: 2 });
  });
});

describe('list state changes', () => {
  it('returns to page 1 on every filter change', () => {
    const paged = { ...EMPTY_TENDER_QUERY, page: 7 };
    expect(updateTenderQuery(paged, { stage: ['open'] }).page).toBe(1);
    expect(updateTenderQuery(paged, { page: 8 }).page).toBe(8);
  });

  it('clears consulting-only filters when consulting is deselected', () => {
    const consulting = updateTenderQuery(EMPTY_TENDER_QUERY, {
      category: ['consulting'],
      subcategory: ['audit'],
      audience: 'firm',
    });
    expect(updateTenderQuery(consulting, { category: ['it'] })).toMatchObject({
      subcategory: [],
      audience: undefined,
    });
  });

  it('knows when filters are active, ignoring paging and order', () => {
    expect(hasActiveFilters({ ...EMPTY_TENDER_QUERY, page: 3, sort: 'deadline' })).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_TENDER_QUERY, stage: ['open'] })).toBe(true);
  });

  it('sends paging to the list and not to the facets', () => {
    const query = { ...EMPTY_TENDER_QUERY, page: 2, sort: 'deadline' as const };
    expect(toListParams(query)).toMatchObject({ page: 2, pageSize: 20, sort: 'deadline' });
    expect(toFacetParams(query)).not.toHaveProperty('page');
    expect(toFacetParams(query)).not.toHaveProperty('sort');
  });
});
