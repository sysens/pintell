import { describe, expect, it } from 'vitest';

import {
  EMPTY_TENDER_QUERY,
  parseTenderQuery,
  serializeTenderQuery,
  toFacetParams,
  toListParams,
  updateTenderQuery,
  type TenderQuery,
} from './filters';

/** The state after a trip through the URL, as the page would read it back. */
function throughUrl(query: TenderQuery): TenderQuery {
  const search = new URLSearchParams(serializeTenderQuery(query));
  const params: Record<string, string | string[]> = {};
  for (const key of new Set(search.keys())) {
    const values = search.getAll(key);
    params[key] = values.length === 1 ? (values[0] ?? '') : values;
  }
  return parseTenderQuery(params).query;
}

/** Every new parameter; list values in the URL's own (sorted) order. */
const ADVANCED: Partial<TenderQuery> = {
  country: ['Tajikistan', 'Uzbekistan'],
  countryMatch: 'all',
  sector: ['energy', 'health'],
  sectorMatch: 'all',
  status: ['open', 'pipeline'],
  eligibility: 'individual',
  language: ['English', 'Spanish; Castilian'],
  authority: ['Agency for “Roads” & Bridges', 'Ministry of Energy'],
  modifiedFrom: '2026-09-01',
  budgetMin: 50_000,
  budgetMax: 2_000_000,
  radar: 'medium',
};

describe('the advanced filters in the URL', () => {
  it('round-trips every new parameter', () => {
    const query = updateTenderQuery(EMPTY_TENDER_QUERY, ADVANCED);
    expect(throughUrl(query)).toEqual(query);
    expect(throughUrl({ ...query, focus: false, view: 'forecasting' })).toEqual({
      ...query,
      focus: false,
      view: 'forecasting',
    });
  });

  it('writes them under the API names', () => {
    const search = serializeTenderQuery(
      updateTenderQuery(EMPTY_TENDER_QUERY, {
        status: ['open'],
        eligibility: 'organisation',
        budgetMax: 1000,
      }),
    );
    expect(search).toBe('budgetMax=1000&eligibility=organisation&status=open');
  });

  it('sends them to the list and the facets', () => {
    const query = updateTenderQuery(EMPTY_TENDER_QUERY, ADVANCED);
    for (const params of [toListParams(query), toFacetParams(query)]) {
      expect(params).toMatchObject(ADVANCED);
    }
  });

  it('drops values the API would refuse', () => {
    const { query } = parseTenderQuery({
      status: ['open', 'shortlisted'],
      eligibility: 'anyone',
      countryMatch: 'most',
      language: 'x',
      authority: 'A',
      modifiedFrom: '2026-02-30x',
      budgetMin: '-5',
    });
    expect(query).toMatchObject({
      status: ['open'],
      eligibility: undefined,
      countryMatch: undefined,
      language: [],
      authority: [],
      modifiedFrom: undefined,
      budgetMin: undefined,
    });
  });

  it('turns a reversed budget range round', () => {
    const { query } = parseTenderQuery({ budgetMin: '500000', budgetMax: '1000' });
    expect(query).toMatchObject({ budgetMin: 1000, budgetMax: 500_000 });
  });
});

describe('the state rules', () => {
  it('never drops eligibility with the consulting sector', () => {
    expect(parseTenderQuery({ eligibility: 'individual' }).query.eligibility).toBe('individual');
    const consulting = updateTenderQuery(EMPTY_TENDER_QUERY, {
      category: ['consulting'],
      audience: 'individual',
      eligibility: 'individual',
    });
    expect(updateTenderQuery(consulting, { category: ['it'] })).toMatchObject({
      audience: undefined,
      eligibility: 'individual',
    });
  });

  it('keeps a match mode only while there are values to match', () => {
    expect(parseTenderQuery({ countryMatch: 'all', sectorMatch: 'all' }).query).toMatchObject({
      countryMatch: undefined,
      sectorMatch: undefined,
    });
    const both = updateTenderQuery(EMPTY_TENDER_QUERY, {
      country: ['Uzbekistan'],
      countryMatch: 'all',
    });
    expect(updateTenderQuery(both, { country: [] }).countryMatch).toBeUndefined();
  });
});
