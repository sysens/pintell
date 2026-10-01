import { describe, expect, it } from 'vitest';

import { createPostHog, noopAnalytics } from './analytics.js';
import { closeRedis, createRedis, redisOptionsFor } from './redis.js';
import { isRequestId, requestId } from './request-id.js';
import { initSentry } from './sentry.js';
import { TimeoutError, withTimeout } from './timeout.js';

describe('requestId', () => {
  it('produces RFC 9562 version 7 UUIDs', () => {
    const id = requestId();
    expect(isRequestId(id)).toBe(true);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  });

  it('encodes the millisecond timestamp first, so ids sort by time', () => {
    const earlier = requestId(Date.UTC(2026, 8, 24, 5, 0, 0));
    const later = requestId(Date.UTC(2026, 8, 24, 5, 0, 1));
    expect(earlier < later).toBe(true);
    expect(earlier.replaceAll('-', '').slice(0, 12)).toBe(
      Date.UTC(2026, 8, 24, 5, 0, 0).toString(16).padStart(12, '0'),
    );
  });

  it('does not repeat', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => requestId(0)));
    expect(ids.size).toBe(2000);
    expect(isRequestId('not-an-id')).toBe(false);
  });
});

describe('withTimeout', () => {
  it('returns the result when the work finishes in time', async () => {
    await expect(withTimeout(Promise.resolve(42), 100, 'fast')).resolves.toBe(42);
  });

  it('rejects with a TimeoutError and aborts the signal it handed out', async () => {
    let signal: AbortSignal | undefined;
    const outcome = withTimeout(
      (received) => {
        signal = received;
        return new Promise<never>(() => undefined);
      },
      10,
      'slow call',
    );
    await expect(outcome).rejects.toBeInstanceOf(TimeoutError);
    await expect(outcome).rejects.toThrow('slow call timed out after 10 ms');
    expect(signal?.aborted).toBe(true);
  });

  it('passes on the work’s own failure and validates the budget', async () => {
    await expect(withTimeout(Promise.reject(new Error('boom')), 100, 'x')).rejects.toThrow('boom');
    await expect(withTimeout(Promise.resolve(1), 0, 'x')).rejects.toThrow(RangeError);
  });
});

describe('redis options', () => {
  it('lets BullMQ workers wait out reconnects', () => {
    expect(redisOptionsFor('queue-worker')).toMatchObject({
      maxRetriesPerRequest: null,
      keepAlive: 30_000,
    });
  });

  it('makes producers fail fast and caches connect lazily', () => {
    expect(redisOptionsFor('queue-producer', 'api')).toMatchObject({
      connectionName: 'api:queue-producer',
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
    });
    const cache = redisOptionsFor('cache');
    expect(cache).toMatchObject({ lazyConnect: true, maxRetriesPerRequest: 1 });
    expect(cache.enableOfflineQueue).toBeUndefined();
  });

  it('does not connect a cache until first use, and closes it without a round trip', async () => {
    const redis = createRedis('redis://127.0.0.1:1', { purpose: 'cache', service: 'test' });
    expect(redis.status).toBe('wait');
    await expect(closeRedis(redis)).resolves.toEqual({ status: 'disconnected' });
    await expect(closeRedis(redis)).resolves.toEqual({ status: 'already-closed' });
  });
});

describe('optional integrations', () => {
  it('turn into explicit no-ops when unconfigured', async () => {
    const sentry = initSentry({ dsn: '  ', environment: 'test' });
    expect(sentry.enabled).toBe(false);
    await expect(sentry.flush(10)).resolves.toBe(true);

    const analytics = createPostHog({ key: '', host: 'https://eu.i.posthog.com' });
    expect(analytics).toBe(noopAnalytics);
    expect(() => {
      analytics.capture({ distinctId: 'user_1', event: 'organization_confirmed' });
    }).not.toThrow();
    await expect(analytics.shutdown()).resolves.toBeUndefined();
  });

  it('refuses an impossible trace sample rate', () => {
    expect(() =>
      initSentry({
        dsn: 'https://key@o1.ingest.sentry.io/1',
        environment: 'test',
        tracesSampleRate: 2,
      }),
    ).toThrow(RangeError);
  });
});
