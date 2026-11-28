import { isRequestId } from '@pintell/server-kit';
import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';

import { resolveRequestId } from '../../http/request-id.js';
import { cacheEntryKey, stableStringify } from '../../infrastructure/cache/cache-keys.js';
import { cacheControlFor, PRIVATE_NO_STORE } from './cache-control.js';
import { localeFromAcceptLanguage, resolveLocale } from './locale.js';
import { buildPage, toLimitOffset } from './pagination.js';

describe('resolveRequestId', () => {
  it('keeps a well-formed inbound UUID, lower-cased', () => {
    expect(resolveRequestId('0190A5F4-7B2C-7D3E-8F41-2A6B9C0D1E2F')).toBe(
      '0190a5f4-7b2c-7d3e-8f41-2a6b9c0d1e2f',
    );
  });

  it('replaces anything else with a fresh UUIDv7', () => {
    for (const header of [
      undefined,
      '',
      'abc',
      '0190a5f4-7b2c-7d3e-8f41-2a6b9c0d1e2f\nX-Evil: 1',
    ]) {
      expect(isRequestId(resolveRequestId(header))).toBe(true);
    }
  });
});

describe('locale resolution', () => {
  const request = (query: object, acceptLanguage?: string) => {
    const fake: Pick<FastifyRequest, 'query' | 'headers'> = {
      query,
      headers: acceptLanguage === undefined ? {} : { 'accept-language': acceptLanguage },
    };
    return fake as FastifyRequest;
  };

  it('prefers ?lang=, then the best Accept-Language match, then Uzbek', () => {
    expect(resolveLocale(request({ lang: 'ru' }, 'en'))).toBe('ru');
    expect(resolveLocale(request({ lang: 'de' }, 'en-GB,en;q=0.9'))).toBe('en');
    expect(resolveLocale(request({}, 'de-DE, ru;q=0.4, en;q=0.8'))).toBe('en');
    expect(resolveLocale(request({}))).toBe('uz');
  });

  it('ignores unsupported and zero-weight languages', () => {
    expect(localeFromAcceptLanguage('fr, en;q=0')).toBeNull();
    expect(localeFromAcceptLanguage('uzbek')).toBeNull();
    expect(localeFromAcceptLanguage('uz-Latn-UZ')).toBe('uz');
  });
});

describe('pagination', () => {
  it('turns a page query into limit and offset', () => {
    expect(toLimitOffset({ page: 3, pageSize: 20 })).toEqual({ limit: 20, offset: 40 });
    expect(() => toLimitOffset({ page: 999, pageSize: 20 })).toThrow(RangeError);
  });

  it('builds the page envelope and never under-reports the total', () => {
    const page = buildPage(['a', 'b'], { page: 2, pageSize: 10 }, { total: 5, isEstimate: true });
    expect(page).toEqual({
      items: ['a', 'b'],
      page: 2,
      pageSize: 10,
      total: 12,
      totalIsEstimate: true,
    });
  });

  it('reports the real total for an empty page past the end', () => {
    // Page 250 of a 218-row list: the offset is no evidence of 4,980 rows.
    const page = buildPage([], { page: 250, pageSize: 20 }, { total: 218, isEstimate: false });
    expect(page).toMatchObject({ items: [], page: 250, total: 218 });
    expect(buildPage([], { page: 1, pageSize: 20 }, { total: 0, isEstimate: false }).total).toBe(0);
  });
});

describe('cache helpers', () => {
  it('serves public caching to anonymous callers only', () => {
    const policy = { kind: 'public', sMaxAge: 60, staleWhileRevalidate: 300 } as const;
    expect(cacheControlFor(policy, null)).toBe('public, s-maxage=60, stale-while-revalidate=300');
    expect(
      cacheControlFor(policy, {
        userId: 'u',
        sessionId: 's',
        organizationId: null,
        organizationRole: null,
      }),
    ).toBe(PRIVATE_NO_STORE);
    expect(cacheControlFor(undefined, null)).toBe(PRIVATE_NO_STORE);
  });

  it('keys entries by namespace, tag versions and a hash of the order-independent key', () => {
    expect(stableStringify({ b: 1, a: [true, { d: null, c: 'x' }] })).toBe(
      '{"a":[true,{"c":"x","d":null}],"b":1}',
    );
    const first = cacheEntryKey('tenders:list', { country: 'UZ', page: 1 }, [['tenders', 4]]);
    const reordered = cacheEntryKey('tenders:list', { page: 1, country: 'UZ' }, [['tenders', 4]]);
    const bumped = cacheEntryKey('tenders:list', { country: 'UZ', page: 1 }, [['tenders', 5]]);
    expect(first).toBe(reordered);
    expect(first).not.toBe(bumped);
    expect(first).toMatch(/^pintell:cache:tenders:list:tenders\.4:[0-9a-f]{32}$/);
    expect(() => cacheEntryKey('Bad Namespace', 1, [])).toThrow(RangeError);
  });
});
