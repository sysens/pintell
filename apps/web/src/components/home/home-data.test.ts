import type { TenderFacets } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { daysSince, focusCountries } from './home-data';

function facets(groups: TenderFacets['countryGroups']): TenderFacets {
  return {
    total: 0,
    countries: [],
    countryGroups: groups,
    sources: [],
    categories: [],
    subcategories: [],
    audiences: [],
    sectors: [],
    noticeTypes: [],
    procurementMethods: [],
    stages: [],
    languages: [],
  };
}

function member(value: string, count: number, iso2: string | null = null) {
  return { value, count, label: null, iso2 };
}

describe('focusCountries', () => {
  it('orders the focus countries by open tenders, then by name', () => {
    const result = focusCountries(
      facets([
        {
          value: 'cis_plus',
          count: 40,
          countries: [
            member('Tajikistan', 8, 'TJ'),
            member('Belarus', 0, 'BY'),
            member('Kyrgyz Republic', 21, 'KG'),
            member('Armenia', 0, 'AM'),
            member('Uzbekistan', 11, 'UZ'),
          ],
        },
      ]),
    );
    expect(result.map((country) => country.value)).toEqual([
      'Kyrgyz Republic',
      'Uzbekistan',
      'Tajikistan',
      'Armenia',
      'Belarus',
    ]);
    expect(result[0]).toEqual({ value: 'Kyrgyz Republic', iso2: 'KG', count: 21 });
  });

  it('lists a country once when two groups share it', () => {
    const result = focusCountries(
      facets([
        { value: 'a', count: 3, countries: [member('Uzbekistan', 3, 'UZ')] },
        { value: 'b', count: 3, countries: [member('Uzbekistan', 3, 'UZ')] },
      ]),
    );
    expect(result).toHaveLength(1);
  });

  it('is empty when the facets could not be read', () => {
    expect(focusCountries(null)).toEqual([]);
  });
});

describe('daysSince', () => {
  it('counts whole calendar days, across a month end', () => {
    expect(daysSince('2026-09-27', '2026-09-27')).toBe(0);
    expect(daysSince('2026-09-26', '2026-09-27')).toBe(1);
    expect(daysSince('2026-08-30', '2026-09-02')).toBe(3);
  });

  it('reads a date a time zone ahead as today', () => {
    expect(daysSince('2026-09-28', '2026-09-27')).toBe(0);
  });

  it('is null for a malformed date', () => {
    expect(daysSince('not-a-date', '2026-09-27')).toBeNull();
  });
});
