import { MAX_PAGE, MAX_PAGE_SIZE, pageQuerySchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { pageToOffset } from './pagination.js';

describe('pageToOffset', () => {
  it('maps the first page to offset zero', () => {
    expect(pageToOffset({ page: 1, pageSize: 20 })).toEqual({ limit: 20, offset: 0 });
  });

  it('skips whole pages', () => {
    expect(pageToOffset({ page: 3, pageSize: 25 })).toEqual({ limit: 25, offset: 50 });
  });

  it('accepts the deepest page the contracts schema allows', () => {
    const query = pageQuerySchema.parse({
      page: String(MAX_PAGE),
      pageSize: String(MAX_PAGE_SIZE),
    });
    expect(pageToOffset(query)).toEqual({
      limit: MAX_PAGE_SIZE,
      offset: (MAX_PAGE - 1) * MAX_PAGE_SIZE,
    });
  });

  it('applies the contracts defaults', () => {
    expect(pageToOffset(pageQuerySchema.parse({}))).toEqual({ limit: 20, offset: 0 });
  });

  it.each([
    { page: 0, pageSize: 20 },
    { page: MAX_PAGE + 1, pageSize: 20 },
    { page: 1.5, pageSize: 20 },
    { page: 1, pageSize: 0 },
    { page: 1, pageSize: MAX_PAGE_SIZE + 1 },
  ])('refuses an unvalidated query outside the caps: %o', (query) => {
    expect(() => pageToOffset(query)).toThrow(RangeError);
  });
});
