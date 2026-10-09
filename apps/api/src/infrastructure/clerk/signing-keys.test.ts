import { generateKeyPairSync } from 'node:crypto';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { silentLog } from '../../common/logging/log-sink.js';
import {
  fetchClerkSigningKeys,
  KEYS_TTL_MS,
  MIN_REFRESH_INTERVAL_MS,
  SigningKeyCache,
} from './signing-keys.js';

/** A loader that counts its calls and answers from a mutable key set (or fails). */
function scriptedLoader(initial: Record<string, string>) {
  const state = { keys: new Map(Object.entries(initial)), failing: false, calls: 0 };
  const load = vi.fn(async () => {
    state.calls += 1;
    await Promise.resolve();
    if (state.failing) {
      throw new Error('Clerk JWKS request answered 429');
    }
    return new Map(state.keys);
  });
  return { state, load };
}

function clock(start = 1_000_000) {
  const time = { now: start };
  return { time, now: () => time.now };
}

describe('SigningKeyCache', () => {
  it('loads once for concurrent lookups and serves a known kid from memory', async () => {
    const { state, load } = scriptedLoader({ ins_1: 'PEM-1' });
    const { now } = clock();
    const cache = new SigningKeyCache(load, silentLog, now);
    await expect(Promise.all([cache.lookup('ins_1'), cache.lookup('ins_1')])).resolves.toEqual([
      'PEM-1',
      'PEM-1',
    ]);
    await cache.lookup('ins_1');
    expect(state.calls).toBe(1);
  });

  it('refuses unknown kids without network work until the interval has passed', async () => {
    const { state, load } = scriptedLoader({ ins_1: 'PEM-1' });
    const { time, now } = clock();
    const cache = new SigningKeyCache(load, silentLog, now);
    await cache.lookup('ins_1');
    const flood = await Promise.all(
      Array.from({ length: 200 }, (_, index) => cache.lookup(`forged_${index}`)),
    );
    expect(flood.every((pem) => pem === null)).toBe(true);
    expect(state.calls).toBe(1);

    // A rotated key appears in Clerk's JWKS: found by the next allowed refresh.
    state.keys.set('ins_2', 'PEM-2');
    time.now += MIN_REFRESH_INTERVAL_MS;
    await expect(Promise.all([cache.lookup('ins_2'), cache.lookup('forged')])).resolves.toEqual([
      'PEM-2',
      null,
    ]);
    expect(state.calls).toBe(2);
  });

  it('keeps answering known kids while expired keys refresh, and drops withdrawn ones', async () => {
    const { state, load } = scriptedLoader({ ins_1: 'PEM-1' });
    const { time, now } = clock();
    const cache = new SigningKeyCache(load, silentLog, now);
    await cache.lookup('ins_1');
    state.keys = new Map([['ins_2', 'PEM-2']]);
    time.now += KEYS_TTL_MS;
    // Stale-while-revalidate: the caller is not held up by the refresh it started.
    await expect(cache.lookup('ins_1')).resolves.toBe('PEM-1');
    await vi.waitFor(() => {
      expect(state.calls).toBe(2);
    });
    await expect(cache.lookup('ins_2')).resolves.toBe('PEM-2');
    await expect(cache.lookup('ins_1')).resolves.toBeNull();
  });

  it('answers unavailable for unknown kids after a failed read, but keeps verifying known ones', async () => {
    const { state, load } = scriptedLoader({ ins_1: 'PEM-1' });
    const { time, now } = clock();
    const cache = new SigningKeyCache(load, silentLog, now);
    await cache.lookup('ins_1');
    state.failing = true;
    time.now += MIN_REFRESH_INTERVAL_MS;
    await expect(cache.lookup('ins_new')).rejects.toThrow('Clerk signing keys are unavailable');
    await expect(cache.lookup('ins_other')).rejects.toThrow('unavailable');
    time.now += KEYS_TTL_MS;
    await expect(cache.lookup('ins_1')).resolves.toBe('PEM-1');
    // One failed read per interval, however many requests arrive.
    expect(state.calls).toBe(3);
  });

  it('reports the very first read failing as unavailable, not as a bad token', async () => {
    const { state, load } = scriptedLoader({});
    state.failing = true;
    const cache = new SigningKeyCache(load, silentLog, clock().now);
    await expect(cache.lookup('ins_1')).rejects.toThrow('unavailable');
  });
});

describe('fetchClerkSigningKeys', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads the RSA keys of the Backend API JWKS as PEM, with the secret key', async () => {
    const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = publicKey.export({ format: 'jwk' });
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(
        Response.json({
          keys: [
            { ...jwk, kid: 'ins_1', use: 'sig', alg: 'RS256' },
            { kid: 'ec_1', kty: 'EC', crv: 'P-256', x: 'x', y: 'y' },
          ],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const keys = await fetchClerkSigningKeys('sk_test_x', new AbortController().signal);
    expect([...keys.keys()]).toEqual(['ins_1']);
    expect(keys.get('ins_1')).toBe(publicKey.export({ type: 'spki', format: 'pem' }).toString());
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.clerk.com/v1/jwks');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer sk_test_x');
  });

  it('fails on an error status or a JWKS without a usable key', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ errors: [] }, { status: 429 })));
    await expect(fetchClerkSigningKeys('sk', new AbortController().signal)).rejects.toThrow(
      'answered 429',
    );
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ keys: [] })));
    await expect(fetchClerkSigningKeys('sk', new AbortController().signal)).rejects.toThrow(
      'no RSA signing key',
    );
  });
});
