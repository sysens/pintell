import { describe, expect, it } from 'vitest';

import {
  EXPERT_DIRECTORY_SORTS,
  EXPERT_SORTS,
  expertDirectoryFacetQuerySchema,
  expertDirectoryQuerySchema,
  expertFacetQuerySchema,
  expertListQuerySchema,
} from './directory.js';

const TERM = '88888888-8888-4888-8888-888888888888';
const OTHER = '99999999-9999-4999-8999-999999999999';

describe('the member directory query', () => {
  it('takes several languages, and one as a one-item list', () => {
    expect(expertDirectoryQuerySchema.parse({ language: [TERM, OTHER] }).language).toEqual([
      TERM,
      OTHER,
    ]);
    expect(expertDirectoryFacetQuerySchema.parse({ language: TERM }).language).toEqual([TERM]);
  });

  it('names chosen facet values by id or slug, one value read as a one-item list', () => {
    expect(expertDirectoryFacetQuerySchema.parse({ id: TERM }).id).toEqual([TERM]);
    expect(expertFacetQuerySchema.parse({ id: ['team-leader', OTHER] }).id).toEqual([
      'team-leader',
      OTHER,
    ]);
    expect(expertDirectoryFacetQuerySchema.parse({}).id).toBeUndefined();
    expect(expertDirectoryFacetQuerySchema.safeParse({ id: 'not a value' }).success).toBe(false);
    expect(
      expertDirectoryFacetQuerySchema.safeParse({ id: Array.from({ length: 51 }, () => TERM) })
        .success,
    ).toBe(false);
  });

  it('adds names Z–A to the orders the console keeps', () => {
    expect(EXPERT_DIRECTORY_SORTS).toEqual(expect.arrayContaining([...EXPERT_SORTS, 'name_desc']));
    expect(expertDirectoryQuerySchema.parse({ sort: 'name_desc' }).sort).toBe('name_desc');
    expect(expertListQuerySchema.safeParse({ sort: 'name_desc' }).success).toBe(false);
  });
});
