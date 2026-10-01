import { describe, expect, it } from 'vitest';

import { summarizeFilters, type FilterSummaryLabels } from './saved-search-summary';

const LABELS: FilterSummaryLabels = {
  query: (text) => `“${text}”`,
  source: (source) => `source ${source}`,
  country: (country) => country,
  category: (category) => `sector ${category}`,
  subcategory: (subcategory) => `focus ${subcategory}`,
  stage: (stage) => `stage ${stage}`,
};

describe('summarizeFilters', () => {
  it('lists words first, then source, country, sector, focus and stage', () => {
    const summary = summarizeFilters(
      {
        stage: ['open'],
        category: ['consulting'],
        country: ['Uzbekistan', 'Kyrgyz Republic'],
        q: '  road design ',
        source: ['worldbank'],
      },
      LABELS,
    );
    expect(summary.map((item) => item.label)).toEqual([
      '“road design”',
      'source worldbank',
      'Uzbekistan',
      'Kyrgyz Republic',
      'sector consulting',
      'stage open',
    ]);
    expect(new Set(summary.map((item) => item.key)).size).toBe(summary.length);
  });

  it('says nothing for a search without labelled filters', () => {
    expect(summarizeFilters({ q: '   ', publishedFrom: '2026-01-01' }, LABELS)).toEqual([]);
  });
});
