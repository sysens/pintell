import { describe, expect, it } from 'vitest';

import { readParams, writeParams } from '@/lib/url-state/params';

import {
  CLEAR_FILTERS,
  countActiveFilters,
  DIRECTORY_PARAMS,
  listPatch,
  toFacetQuery,
  toFilters,
  toListQuery,
} from './directory-params';

function fromUrl(query: string) {
  return readParams(DIRECTORY_PARAMS, new URLSearchParams(query));
}

describe('directory URL → list query', () => {
  it('maps every filter to the API parameter of the same name, lists as arrays', () => {
    const params = fromUrl(
      'q=water&family=engineering&role=team-leader,hydrologist&category=cat1&job=j1,j2&skill=s1' +
        '&company=c1&region=r1&institution=i1&organization=o1&certificate=x1&issuer=o2' +
        '&language=l1&degree=master&languageLevel=B2&proficiency=professional' +
        '&minExperienceYears=10&sort=experience&page=3',
    );
    expect(toListQuery(params)).toEqual({
      q: 'water',
      family: ['engineering'],
      role: ['team-leader', 'hydrologist'],
      category: ['cat1'],
      job: ['j1', 'j2'],
      skill: ['s1'],
      company: ['c1'],
      region: ['r1'],
      institution: ['i1'],
      organization: ['o1'],
      certificate: ['x1'],
      issuer: ['o2'],
      language: 'l1',
      degree: 'master',
      languageLevel: 'B2',
      proficiency: 'professional',
      minExperienceYears: 10,
      sort: 'experience',
      page: 3,
    });
  });

  it('drops values the contract would refuse and falls back to name order on page 1', () => {
    const params = fromUrl(
      'role=Team Leader,ok-slug&job=,bad id&degree=doctor&languageLevel=D1' +
        '&minExperienceYears=99&sort=random&page=0&language=a,b',
    );
    expect(toListQuery(params)).toEqual({ role: ['ok-slug'], sort: 'name', page: 1 });
  });

  it('counts applied values across the panel, not the search box', () => {
    const params = fromUrl('q=x&role=a,b&job=j1&degree=phd&minExperienceYears=5');
    expect(countActiveFilters(params)).toBe(5);
    expect(countActiveFilters(fromUrl('q=x&sort=updated'))).toBe(0);
  });

  it('resets the page when a filter changes and clears everything but the sort', () => {
    const current = 'job=j1&page=4&sort=updated';
    const added = writeParams(DIRECTORY_PARAMS, current, listPatch('job', ['j1', 'j2']));
    expect(added).toBe('job=j1%2Cj2&sort=updated');
    expect(writeParams(DIRECTORY_PARAMS, added, CLEAR_FILTERS)).toBe('sort=updated');
    // An emptied selection is a removal, not an empty parameter.
    expect(writeParams(DIRECTORY_PARAMS, added, listPatch('job', []))).toBe('sort=updated');
  });
});

describe('facet query', () => {
  it('counts a facet under the other filters only, with the type-ahead text', () => {
    const filters = toFilters(fromUrl('role=team-leader&job=j1&language=l1&degree=master'));
    expect(toFacetQuery(filters, 'job', 'eng')).toEqual({
      role: ['team-leader'],
      language: 'l1',
      degree: 'master',
      contains: 'eng',
      limit: 30,
    });
    expect(toFacetQuery(filters, 'language', undefined, 100)).toEqual({
      role: ['team-leader'],
      job: ['j1'],
      degree: 'master',
      limit: 100,
    });
  });
});
