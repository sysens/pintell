import { ApiRequestError } from '@pintell/api-client';
import { describe, expect, it } from 'vitest';

import { retryDelayMs, shouldRetryQuery } from './errors';
import { cachePolicyFor, cacheTagsFor, PUBLIC_REVALIDATE_SECONDS } from './fetch-policy';

describe('server fetch cache policy', () => {
  it('caches public reads for a minute with purge tags', () => {
    expect(cachePolicyFor('public', 'http://api:4000/v1/tenders/OP1?x=1', ['tender:OP1'])).toEqual({
      next: {
        revalidate: PUBLIC_REVALIDATE_SECONDS,
        tags: ['api', 'api:tenders', 'api:/v1/tenders/OP1', 'tender:OP1'],
      },
    });
  });

  it('never caches member reads', () => {
    expect(cachePolicyFor('member', 'http://api:4000/v1/me')).toEqual({ cache: 'no-store' });
  });

  it('keeps tags within the Next.js limits', () => {
    const tags = cacheTagsFor(`http://api/v1/tenders/${'x'.repeat(400)}`);
    expect(tags.every((tag) => tag.length <= 256)).toBe(true);
  });
});

describe('query retry policy', () => {
  const failure = (status: number, code: ApiRequestError['code']) =>
    new ApiRequestError({ code, status, message: 'failed' });

  it('retries transient failures a bounded number of times', () => {
    expect(shouldRetryQuery(0, failure(503, 'service_unavailable'))).toBe(true);
    expect(shouldRetryQuery(0, failure(0, 'service_unavailable'))).toBe(true);
    expect(shouldRetryQuery(2, failure(503, 'service_unavailable'))).toBe(false);
  });

  it('never retries client errors or programming errors', () => {
    expect(shouldRetryQuery(0, failure(403, 'organization_pending'))).toBe(false);
    expect(shouldRetryQuery(0, failure(404, 'not_found'))).toBe(false);
    expect(shouldRetryQuery(0, new TypeError('bad'))).toBe(false);
  });

  it('honours Retry-After', () => {
    const throttled = new ApiRequestError({
      code: 'throttled',
      status: 429,
      message: 'slow down',
      retryAfterSeconds: 3,
    });
    expect(retryDelayMs(0, throttled)).toBe(3000);
    expect(retryDelayMs(1, new TypeError('x'))).toBe(2000);
  });
});
