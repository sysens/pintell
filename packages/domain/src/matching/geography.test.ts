import type { VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { CONTRACTOR, EMPTY_CAPABILITY, ROAD_TENDER, contract } from './__fixtures__/inputs.js';
import { scoreGeography } from './geography.js';

const workedIn = (country: string): VendorCapability => ({
  scalars: {},
  collections: { contracts: [contract({ sector: 'construction', country })] },
});

describe('scoreGeography', () => {
  it('scores registration in a tender country in full, whatever the spelling', () => {
    const kyrgyz = { ...ROAD_TENDER, countries: ['Kyrgyz Republic'] };
    expect(
      scoreGeography(kyrgyz, { ...CONTRACTOR, countries: ['Kyrgyzstan'] }, EMPTY_CAPABILITY),
    ).toEqual({
      score: 100,
      reasons: [
        {
          code: 'geography_country_match',
          params: { country: 'Kyrgyz Republic', basis: 'registered' },
        },
      ],
    });
  });

  it('checks every country of a multi-country notice', () => {
    const regional = { ...ROAD_TENDER, countries: ['Mongolia', 'Uzbekistan'] };
    expect(scoreGeography(regional, CONTRACTOR, EMPTY_CAPABILITY).score).toBe(100);
  });

  it('scores completed work in a tender country below registration', () => {
    const abroad = { ...CONTRACTOR, countries: ['Turkiye'] };
    expect(scoreGeography(ROAD_TENDER, abroad, workedIn('Uzbekistan'))).toEqual({
      score: 80,
      reasons: [
        { code: 'geography_country_match', params: { country: 'Uzbekistan', basis: 'contracts' } },
      ],
    });
  });

  it('scores presence in the same region', () => {
    const neighbour = { ...CONTRACTOR, countries: ['Kazakhstan'] };
    expect(scoreGeography(ROAD_TENDER, neighbour, EMPTY_CAPABILITY)).toEqual({
      score: 60,
      reasons: [{ code: 'geography_region_match', params: { region: 'central_asia' } }],
    });
    expect(
      scoreGeography(ROAD_TENDER, { ...CONTRACTOR, countries: ['Turkiye'] }, workedIn('Tajikistan'))
        .score,
    ).toBe(60);
  });

  it('matches through a country that sits in two regions', () => {
    const afghan = { ...ROAD_TENDER, countries: ['Afghanistan'] };
    expect(
      scoreGeography(afghan, { ...CONTRACTOR, countries: ['Pakistan'] }, EMPTY_CAPABILITY)
        .reasons[0],
    ).toEqual({
      code: 'geography_region_match',
      params: { region: 'south_asia' },
    });
  });

  it('scores no presence low but not as a bar', () => {
    expect(
      scoreGeography(ROAD_TENDER, { ...CONTRACTOR, countries: ['Kenya'] }, EMPTY_CAPABILITY),
    ).toEqual({
      score: 25,
      reasons: [{ code: 'geography_no_presence', params: { country: 'Uzbekistan' } }],
    });
  });

  it('is unknown when either side names no country', () => {
    expect(
      scoreGeography({ ...ROAD_TENDER, countries: [' '] }, CONTRACTOR, EMPTY_CAPABILITY),
    ).toEqual({
      score: null,
      reasons: [{ code: 'geography_unknown', params: { missing: 'tender_countries' } }],
    });
    expect(scoreGeography(ROAD_TENDER, { ...CONTRACTOR, countries: [] }, EMPTY_CAPABILITY)).toEqual(
      {
        score: null,
        reasons: [{ code: 'geography_unknown', params: { missing: 'organization_countries' } }],
      },
    );
  });
});
