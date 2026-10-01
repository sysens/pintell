import { tenderListQuerySchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { buildUrl, serializeQuery } from './query.js';

describe('serializeQuery', () => {
  it('sorts keys so equal filters produce equal URLs', () => {
    expect(serializeQuery({ page: 2, category: ['it'], q: 'roads' })).toBe(
      'category=it&page=2&q=roads',
    );
    expect(serializeQuery({ q: 'roads', page: 2, category: ['it'] })).toBe(
      serializeQuery({ category: ['it'], page: 2, q: 'roads' }),
    );
  });

  it('repeats the key for lists, sorted and de-duplicated', () => {
    expect(serializeQuery({ country: ['Uzbekistan', 'Kazakhstan', 'Uzbekistan'] })).toBe(
      'country=Kazakhstan&country=Uzbekistan',
    );
  });

  it('writes booleans, numbers and dates canonically', () => {
    expect(
      serializeQuery({
        hasDocuments: false,
        unreadOnly: true,
        page: 3,
        from: new Date(Date.UTC(2026, 8, 24, 6, 30)),
      }),
    ).toBe('from=2026-09-24T06%3A30%3A00.000Z&hasDocuments=false&page=3&unreadOnly=true');
  });

  it('omits undefined, null, empty strings and empty lists', () => {
    expect(serializeQuery({ q: '', country: [], source: undefined, projectId: null })).toBe('');
    expect(serializeQuery(undefined)).toBe('');
  });

  it('percent-encodes keys and values (spaces as %20, never +)', () => {
    expect(serializeQuery({ q: 'water & sanitation', country: ['Korea, Republic of'] })).toBe(
      'country=Korea%2C%20Republic%20of&q=water%20%26%20sanitation',
    );
  });

  it('refuses values that have no canonical form', () => {
    expect(() => serializeQuery({ page: Number.NaN })).toThrow(TypeError);
    expect(() => serializeQuery({ from: new Date('not a date') })).toThrow(TypeError);
  });

  it('round-trips through the server-side query schema', () => {
    const query = serializeQuery({
      category: ['consulting', 'it'],
      hasDocuments: true,
      deadlineFrom: '2026-10-01',
      page: 2,
    });
    const params = new URLSearchParams(query);
    const parsed = tenderListQuerySchema.parse({
      category: params.getAll('category'),
      hasDocuments: params.get('hasDocuments'),
      deadlineFrom: params.get('deadlineFrom'),
      page: params.get('page'),
    });
    expect(parsed).toMatchObject({
      category: ['consulting', 'it'],
      hasDocuments: true,
      deadlineFrom: '2026-10-01',
      page: 2,
    });
  });
});

describe('buildUrl', () => {
  it('joins base URLs with or without a trailing slash or prefix', () => {
    expect(buildUrl('https://api.pintell.uz/', '/v1/tenders')).toBe(
      'https://api.pintell.uz/v1/tenders',
    );
    expect(buildUrl('/api', '/v1/me')).toBe('/api/v1/me');
    expect(buildUrl('https://api.pintell.uz', '/v1/tenders', { page: 2 })).toBe(
      'https://api.pintell.uz/v1/tenders?page=2',
    );
  });
});
