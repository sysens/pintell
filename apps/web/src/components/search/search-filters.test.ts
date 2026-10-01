import { describe, expect, it } from 'vitest';

import { filteredSearchHref, NO_SEARCH_FILTERS, parseSearchFilters } from './search-filters';

describe('search filters in the URL', () => {
  it('reads a consulting field and a source kind', () => {
    const params = new URLSearchParams(
      'q=audit&category=consulting&subcategory=audit&source=award',
    );
    expect(parseSearchFilters(params, { query: 'audit', category: 'consulting' })).toEqual({
      subcategory: 'audit',
      sourceType: 'award',
    });
  });

  it('drops a consulting field without its sector, and unknown values', () => {
    expect(
      parseSearchFilters(
        { q: 'roads', category: 'construction', subcategory: 'audit', source: 'pdf' },
        { query: 'roads', category: 'construction' },
      ),
    ).toEqual(NO_SEARCH_FILTERS);
  });

  it('writes the filters after the query and the sector', () => {
    expect(
      filteredSearchHref(
        { query: 'audit firm', category: 'consulting' },
        { subcategory: 'audit', sourceType: 'document' },
      ),
    ).toBe('/search?q=audit+firm&category=consulting&subcategory=audit&source=document');
    expect(
      filteredSearchHref(
        { query: 'roads', category: null },
        { subcategory: 'audit', sourceType: null },
      ),
    ).toBe('/search?q=roads');
    expect(filteredSearchHref({ query: null, category: null }, NO_SEARCH_FILTERS)).toBe('/search');
  });
});
