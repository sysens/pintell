import { describe, expect, it } from 'vitest';

import { MAX_NOTICE_ID_FILTER, tenderFiltersSchema, tenderListQuerySchema } from './filters.js';
import { tenderFacetsSchema, tenderStatsSchema } from './stats.js';

describe('tender filters', () => {
  it('reads the legacy filters from a query string', () => {
    expect(
      tenderFiltersSchema.parse({
        focus: 'false',
        noticeId: 'OP1',
        hasProject: 'true',
        hasDeadline: 'false',
        projectTeamLead: ' Ivanova ',
        projectAmountMin: '1000000',
        projectAmountMax: '5000000',
      }),
    ).toEqual({
      focus: false,
      noticeId: ['OP1'],
      hasProject: true,
      hasDeadline: false,
      projectTeamLead: 'Ivanova',
      projectAmountMin: 1_000_000,
      projectAmountMax: 5_000_000,
    });
  });

  it('reads sector keys and opportunity kinds as lists, and refuses a bank label', () => {
    expect(
      tenderFiltersSchema.parse({ sector: ['energy', 'water_urban'], kind: 'upcoming' }),
    ).toEqual({ sector: ['energy', 'water_urban'], kind: ['upcoming'] });
    expect(tenderFiltersSchema.safeParse({ sector: 'Energy' }).success).toBe(false);
  });

  it('reads a named list view, and refuses an unknown one', () => {
    expect(tenderListQuerySchema.parse({ view: 'job_board' })).toMatchObject({ view: 'job_board' });
    expect(tenderFiltersSchema.safeParse({ view: 'pipeline' }).success).toBe(false);
  });

  it('refuses a reversed financing range, a one-letter part and too many notices', () => {
    expect(
      tenderListQuerySchema.safeParse({ projectAmountMin: '10', projectAmountMax: '5' }).success,
    ).toBe(false);
    expect(tenderFiltersSchema.safeParse({ countryContains: 'k' }).success).toBe(false);
    const ids = Array.from(
      { length: MAX_NOTICE_ID_FILTER + 1 },
      (_, index) => `OP${String(index)}`,
    );
    expect(tenderFiltersSchema.safeParse({ noticeId: ids }).success).toBe(false);
  });
});

describe('tender stats and facets', () => {
  it('carries the focus feed figures', () => {
    expect(Object.keys(tenderStatsSchema.shape.focus.shape)).toEqual([
      'total',
      'closingToday',
      'categorised',
      'countries',
    ]);
  });

  it('gives every focus country a flag code or an explicit null', () => {
    const group = (iso2: string | null | undefined) => ({
      value: 'cis_plus',
      count: 1,
      countries: [{ value: 'Uzbekistan', count: 1, label: null, iso2 }],
    });
    const facets = (iso2: string | null | undefined) =>
      tenderFacetsSchema.shape.countryGroups.safeParse([group(iso2)]).success;
    expect(facets('UZ')).toBe(true);
    expect(facets(null)).toBe(true);
    expect(facets(undefined)).toBe(false);
    expect(facets('uzb')).toBe(false);
  });
});
