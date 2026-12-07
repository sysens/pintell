import { describe, expect, it } from 'vitest';

import { facetPatch } from './facets';
import { EMPTY_TENDER_QUERY } from './filters';

describe('the status filter of the one tenders list', () => {
  const feed = { ...EMPTY_TENDER_QUERY, focus: true };
  const archive = { ...EMPTY_TENDER_QUERY, focus: false };

  it('keeps the feed while only open opportunities are ticked', () => {
    expect(facetPatch(feed, 'stage', ['open'])).toEqual({});
  });

  it('opens the archive for closed ones, or for every status', () => {
    expect(facetPatch(feed, 'stage', ['open', 'closed'])).toEqual({
      focus: false,
      stage: ['open', 'closed'],
    });
    expect(facetPatch(feed, 'stage', [])).toEqual({ focus: false, stage: [] });
  });

  it('only filters the archive by status', () => {
    expect(facetPatch(archive, 'stage', ['closed'])).toEqual({ stage: ['closed'] });
  });
});
