import { MAX_PAGE } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { enumParam, intParam, pageParam, readParams, textParam, writeParams } from './params';

const SPEC = {
  status: enumParam(['pending', 'confirmed', 'rejected'] as const),
  q: textParam,
  page: pageParam,
};

describe('readParams', () => {
  it('reads valid values with their types', () => {
    const params = new URLSearchParams('status=pending&q=%20acme%20&page=3');
    expect(readParams(SPEC, params)).toEqual({ status: 'pending', q: 'acme', page: 3 });
  });

  it('drops values the API would refuse instead of sending them', () => {
    const params = new URLSearchParams(`status=deleted&q=%20%20&page=${String(MAX_PAGE + 1)}`);
    expect(readParams(SPEC, params)).toEqual({});
    expect(readParams(SPEC, new URLSearchParams('page=0'))).toEqual({});
    expect(readParams(SPEC, new URLSearchParams('page=2.5'))).toEqual({});
    expect(readParams(SPEC, new URLSearchParams(`q=${'x'.repeat(201)}`))).toEqual({});
  });

  it('ignores parameters outside the spec', () => {
    expect(readParams(SPEC, new URLSearchParams('utm=1&status=rejected'))).toEqual({
      status: 'rejected',
    });
  });

  it('bounds integers', () => {
    const limit = intParam(1, 10);
    expect(limit.parse('10')).toBe(10);
    expect(limit.parse('11')).toBeUndefined();
    expect(limit.parse('-1')).toBeUndefined();
  });
});

describe('writeParams', () => {
  it('sets and removes filters in a canonical order', () => {
    expect(writeParams(SPEC, 'q=acme', { status: 'confirmed' })).toBe('q=acme&status=confirmed');
    expect(writeParams(SPEC, 'q=acme&status=confirmed', { status: undefined })).toBe('q=acme');
    expect(writeParams(SPEC, 'q=acme', { q: '' })).toBe('');
  });

  it('returns to the first page when a filter changes', () => {
    expect(writeParams(SPEC, 'page=4&status=pending', { status: 'rejected' })).toBe(
      'status=rejected',
    );
  });

  it('keeps the page when the filter is set to its current value', () => {
    expect(writeParams(SPEC, 'page=4&status=pending', { status: 'pending' })).toBe(
      'page=4&status=pending',
    );
  });

  it('changes only the page when paginating, and drops page 1', () => {
    expect(writeParams(SPEC, 'status=pending', { page: 2 })).toBe('page=2&status=pending');
    expect(writeParams(SPEC, 'page=2&status=pending', { page: 1 })).toBe('status=pending');
  });

  it('keeps parameters it does not own', () => {
    expect(writeParams(SPEC, 'tab=usage&page=2', { q: 'acme' })).toBe('q=acme&tab=usage');
  });
});
