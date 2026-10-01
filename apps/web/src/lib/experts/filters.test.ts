import { describe, expect, it } from 'vitest';

import {
  EMPTY_EXPERT_QUERY,
  expertsHref,
  hasExpertFilters,
  parseExpertQuery,
  pinChosen,
  serializeExpertQuery,
  toggleExpertValue,
  toListParams,
  updateExpertQuery,
} from './filters';

/** Parses a query string the way Next.js hands `searchParams` to a page. */
function fromSearch(search: string): Record<string, string | string[]> {
  const params: Record<string, string | string[]> = {};
  for (const [key, value] of new URLSearchParams(search)) {
    const existing = params[key];
    params[key] =
      existing === undefined
        ? value
        : Array.isArray(existing)
          ? [...existing, value]
          : [existing, value];
  }
  return params;
}

describe('expert directory URL state', () => {
  it('round-trips every filter through the URL', () => {
    const query = updateExpertQuery(EMPTY_EXPERT_QUERY, {
      q: 'road engineer',
      lists: {
        ...EMPTY_EXPERT_QUERY.lists,
        role: ['road-engineer', 'team-leader'],
        skill: ['term_12'],
        region: ['term_40'],
        language: ['term_en', 'term_ru'],
      },
      degree: 'master',
      languageLevel: 'B2',
      proficiency: 'professional',
      minExperienceYears: 10,
      sort: 'name_desc',
    });
    const search = serializeExpertQuery({ ...query, page: 3 });
    const parsed = parseExpertQuery(fromSearch(search));
    expect(parsed).toEqual({ ...query, page: 3 });
    expect(serializeExpertQuery(parsed)).toBe(search);
  });

  it('leaves page 1 and empty filters out of the address', () => {
    expect(expertsHref(EMPTY_EXPERT_QUERY)).toBe('/experts');
    expect(hasExpertFilters(EMPTY_EXPERT_QUERY)).toBe(false);
    expect(expertsHref(updateExpertQuery(EMPTY_EXPERT_QUERY, { minExperienceYears: 5 }))).toBe(
      '/experts?minExperienceYears=5',
    );
  });

  it('drops invalid values and a level without a language', () => {
    const parsed = parseExpertQuery(
      fromSearch(
        'role=Not A Slug&role=team-leader&degree=diploma&languageLevel=C1&minExperienceYears=90&page=0',
      ),
    );
    expect(parsed.lists.role).toEqual(['team-leader']);
    expect(parsed.degree).toBeUndefined();
    expect(parsed.languageLevel).toBeUndefined();
    expect(parsed.minExperienceYears).toBeUndefined();
    expect(parsed.page).toBe(1);
  });

  it('returns to page 1 on any filter change and clears the level with the last language', () => {
    const paged = {
      ...updateExpertQuery(EMPTY_EXPERT_QUERY, {
        lists: { ...EMPTY_EXPERT_QUERY.lists, language: ['term_en'] },
        languageLevel: 'C1',
      }),
      page: 4,
    };
    const cleared = updateExpertQuery(paged, {
      lists: { ...EMPTY_EXPERT_QUERY.lists, language: [] },
    });
    expect(cleared.page).toBe(1);
    expect(cleared.languageLevel).toBeUndefined();
  });

  it('sends several languages to the API as one list', () => {
    const query = toggleExpertValue(
      toggleExpertValue(EMPTY_EXPERT_QUERY, 'language', 'term_ru'),
      'language',
      'term_uz',
    );
    expect(toListParams(query).language).toEqual(['term_ru', 'term_uz']);
  });

  it('switches a card tag on and off as a filter, back on page 1', () => {
    const on = toggleExpertValue({ ...EMPTY_EXPERT_QUERY, page: 3 }, 'skill', 'term_gis');
    expect(on).toMatchObject({ page: 1, lists: { skill: ['term_gis'] } });
    expect(expertsHref(on)).toBe('/experts?skill=term_gis');
    expect(toggleExpertValue(on, 'skill', 'term_gis').lists.skill).toEqual([]);
  });

  it('pins chosen values the facet no longer lists above the listed ones', () => {
    const listed = [
      { value: 'term_gis', name: 'GIS', count: 12 },
      { value: 'term_cad', name: 'CAD', count: 3 },
    ];
    const chosen = [
      { value: 'term_cad', name: 'CAD', count: 3 },
      { value: 'term_bim', name: 'BIM', count: 0 },
    ];
    expect(pinChosen(listed, chosen).map((item) => item.value)).toEqual([
      'term_bim',
      'term_gis',
      'term_cad',
    ]);
    expect(pinChosen(listed, [])).toEqual(listed);
  });
});
