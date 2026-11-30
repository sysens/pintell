import { tenderFacetsSchema, tenderFiltersSchema } from '@pintell/contracts';
import { AWARD_NOTICE_TYPE as DB_AWARD_TYPE } from '@pintell/db';
import { AWARD_NOTICE_TYPE } from '@pintell/domain/tenders';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { facetQuery, type FacetRow } from './tender-facets.repository.js';
import { toTenderFacets } from './tender-facets.mapper.js';
import { countryGroupDefinitions, focusRegion, resolveTenderFilters } from './tender-filters.js';

const dialect = new PgDialect({ casing: 'snake_case' });
const now = new Date('2026-09-24T08:00:00.000Z');

function arms(query: Record<string, string | readonly string[]>): Map<string, string> {
  const filters = resolveTenderFilters(tenderFiltersSchema.parse(query));
  const rendered = dialect.sqlToQuery(facetQuery(filters, now, countryGroupDefinitions())).sql;
  const byName = new Map<string, string>();
  for (const arm of rendered.split(' union all ')) {
    const name = /^\(select '([a-z_]+)'::text/.exec(arm)?.[1];
    if (name !== undefined && !byName.has(name)) {
      byName.set(name, arm);
    }
  }
  return byName;
}

describe('resolveTenderFilters', () => {
  it('canonicalises countries for the array and expands a known group', () => {
    const input = resolveTenderFilters(
      tenderFiltersSchema.parse({ country: ['Kyrgyzstan'], countryGroup: 'cis_plus' }),
    );
    expect(input.canonicalCountries).toEqual(['Kyrgyz Republic']);
    expect(input.countryGroupMembers).toContain('Uzbekistan');
    expect(input).not.toHaveProperty('countryGroup');
  });

  it('binds the focus switch to the product region', () => {
    const input = resolveTenderFilters(tenderFiltersSchema.parse({ focus: 'true' }));
    expect(input.focus).toBe(true);
    expect(input.focusCountries).toEqual(focusRegion());
    expect(focusRegion()).toContain('Afghanistan');
  });

  it('resolves an unknown group to null, which matches nothing', () => {
    const input = resolveTenderFilters(tenderFiltersSchema.parse({ countryGroup: 'atlantis' }));
    expect(input.countryGroupMembers).toBeNull();
  });

  it('agrees with the domain on what an award notice is', () => {
    expect(DB_AWARD_TYPE).toBe(AWARD_NOTICE_TYPE);
  });
});

describe('facetQuery', () => {
  it('counts every facet in one statement', () => {
    expect([...arms({}).keys()]).toEqual([
      'total',
      'country',
      'group',
      'group_country',
      'source',
      'category',
      'subcategory',
      'audience',
      'sector',
      'notice_type',
      'method',
      'stage',
      'language',
    ]);
  });

  it('adds regional notices as one more country value, counted under every other filter', () => {
    const filters = resolveTenderFilters(
      tenderFiltersSchema.parse({ country: 'Regional', category: 'it' }),
    );
    const query = dialect.sqlToQuery(facetQuery(filters, now, countryGroupDefinitions()));
    const regional = query.sql
      .split(' union all ')
      .find((arm) => arm.includes('"notices"."region_label" is not null having count(*) > 0'));
    expect(regional).toBeDefined();
    expect(regional).toContain('"notices"."category" in');
    expect(query.params).toContain('Regional');
  });

  it('excludes each facet’s own filter and keeps every other one', () => {
    const byName = arms({ country: 'Uzbekistan', source: 'adb', category: 'it', q: 'audit' });
    const countryFilter = 'upper("notices"."country") in';
    const sourceFilter = '"notices"."source" in';
    expect(byName.get('total')).toContain(countryFilter);
    expect(byName.get('total')).toContain(sourceFilter);
    expect(byName.get('country')).not.toContain(countryFilter);
    expect(byName.get('country')).toContain(sourceFilter);
    expect(byName.get('source')).not.toContain(sourceFilter);
    expect(byName.get('source')).toContain(countryFilter);
    expect(byName.get('category')).not.toContain('"notices"."category" in');
    expect(byName.get('sector')).toContain('unnest("notices"."sectors")');
    expect(byName.get('sector')).toContain(sourceFilter);
    // Text search stays on every arm: facets describe the searched set.
    for (const arm of byName.values()) {
      expect(arm).toContain('websearch_to_tsquery');
    }
  });

  it('counts group members without any country filter, so the flag strip never zeroes itself', () => {
    const byName = arms({ country: 'Uzbekistan', countryContains: 'uzb', source: 'adb' });
    expect(byName.get('group_country')).not.toContain('upper("notices"."country") in');
    expect(byName.get('group_country')).not.toContain('"notices"."country" ilike');
    expect(byName.get('group_country')).toContain('"notices"."source" in');
    expect(byName.get('group')).toContain('upper("notices"."country") in');
  });

  it('keeps the focus feed on every arm', () => {
    for (const arm of arms({ focus: 'true' }).values()) {
      expect(arm).toContain('"notices"."countries" &&');
    }
  });

  it('bounds the long-tail facets', () => {
    const byName = arms({});
    expect(byName.get('country')).toContain('limit 300');
    expect(byName.get('notice_type')).toContain('limit 300');
    expect(byName.get('method')).toContain('limit 300');
    expect(byName.get('language')).toContain('limit 30)');
  });

  it('counts languages without their own filter, blanks left out', () => {
    const byName = arms({ language: 'French', source: 'adb' });
    const languageFilter = 'lower("notices"."notice_language") in';
    expect(byName.get('total')).toContain(languageFilter);
    expect(byName.get('language')).not.toContain(languageFilter);
    expect(byName.get('language')).toContain('"notices"."source" in');
    expect(byName.get('language')).toContain(`nullif("notices"."notice_language", '') is not null`);
  });
});

describe('toTenderFacets', () => {
  const groups = countryGroupDefinitions();
  const row = (
    facet: FacetRow['facet'],
    value: string | null,
    count: number,
    label: string | null = null,
  ): FacetRow => ({
    facet,
    value,
    label,
    count,
  });

  it('zero-fills enumerated facets and group members, sorts the rest by count', () => {
    const facets = toTenderFacets(
      [
        row('total', null, 12),
        row('country', 'Uzbekistan', 4),
        row('country', 'Tajikistan', 9),
        row('group', 'cis_plus', 11),
        row('group_country', 'Uzbekistan', 4, 'cis_plus'),
        row('source', 'worldbank', 12),
        row('category', 'consulting', 5),
        row('category', 'retired_value', 1),
        row('sector', 'energy', 2),
        row('sector', 'health', 6),
        row('method', 'QCBS', 3, 'Quality and Cost-Based Selection'),
        row('stage', 'open', 7),
        row('language', 'French', 3),
        row('language', 'English', 9),
        row('language', '  ', 1),
      ],
      groups,
    );
    expect(tenderFacetsSchema.parse(facets)).toEqual(facets);
    expect(facets.total).toBe(12);
    expect(facets.countries.map((bucket) => bucket.value)).toEqual(['Tajikistan', 'Uzbekistan']);
    expect(facets.sources).toEqual([
      { value: 'worldbank', count: 12, label: null },
      { value: 'adb', count: 0, label: null },
      { value: 'ebrd', count: 0, label: null },
      { value: 'aiib', count: 0, label: null },
      // The mirror-only funders are synced banks too: listed, zeros included.
      ...['ungm', 'isdb', 'afdb', 'ec', 'ted', 'iadb', 'grantsgov'].map((value) => ({
        value,
        count: 0,
        label: null,
      })),
    ]);
    expect(facets.categories).toEqual([{ value: 'consulting', count: 5, label: null }]);
    expect(facets.sectors.map((bucket) => bucket.value)).toEqual(['health', 'energy']);
    expect(facets.procurementMethods[0]?.label).toBe('Quality and Cost-Based Selection');
    expect(facets.stages.find((bucket) => bucket.value === 'closed')?.count).toBe(0);
    expect(facets.languages).toEqual([
      { value: 'English', count: 9, label: null },
      { value: 'French', count: 3, label: null },
    ]);
    const cis = facets.countryGroups.find((group) => group.value === 'cis_plus');
    expect(cis?.count).toBe(11);
    expect(cis?.countries.find((bucket) => bucket.value === 'Uzbekistan')?.count).toBe(4);
    expect(cis?.countries.find((bucket) => bucket.value === 'Armenia')?.count).toBe(0);
    expect(cis?.countries.find((bucket) => bucket.value === 'Kyrgyz Republic')?.iso2).toBe('KG');
  });
});
