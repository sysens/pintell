import type { NoticeSource } from '@pintell/contracts';
import type { ObjectStore, StoredObject } from '@pintell/documents/storage';
import { type BankIdentity, type FetchedLogo, UpstreamHttpError } from '@pintell/sources';
import { describe, expect, it } from 'vitest';

import { FixedClock, testContext } from '../../testing/fakes.js';
import { fakeUpstreams } from '../../testing/fakes-ingest.js';
import { RefreshSourceLogosHandler } from './refresh-source-logos.handler.js';
import { SourceLogoStore, type StoredLogo } from './source-logo-store.js';

const NOW = new Date('2026-09-28T03:13:00.000Z');
const PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 48,
  0, 0, 0, 48, 8, 6, 0, 0, 0,
]);
const WHITE_MARK = new TextEncoder().encode(
  '<svg viewBox="0 0 31 31" onload="alert(1)"><path d="M0 0h31v31H0z" fill="white"/></svg>',
);

class MemoryLogoStore extends SourceLogoStore {
  readonly saved = new Map<NoticeSource, StoredLogo>();
  readonly failures = new Map<NoticeSource, string>();

  save(logo: StoredLogo): Promise<void> {
    this.saved.set(logo.source, logo);
    return Promise.resolve();
  }

  recordFailure(source: NoticeSource, error: string): Promise<void> {
    this.failures.set(source, error);
    return Promise.resolve();
  }
}

function served(identity: BankIdentity, bytes: Uint8Array, located: 'page' | 'fallback') {
  const file = {
    url: located === 'page' ? `${identity.homepageUrl}logo` : identity.logo.fallbackUrl,
    status: 200,
    contentType: 'application/octet-stream',
    filename: null,
    bytes,
  };
  return { file, located, problem: located === 'page' ? null : 'the page names no logo' };
}

function run(fetch: (identity: BankIdentity) => Promise<FetchedLogo>) {
  const store = new MemoryLogoStore();
  const keys: string[] = [];
  const objects: Pick<ObjectStore, 'putContent'> = {
    putContent: (bytes, options): Promise<StoredObject> => {
      const key = options.keyFor?.('b'.repeat(64), options.suffix) ?? 'documents/x';
      keys.push(key);
      return Promise.resolve({
        key,
        sha256: 'b'.repeat(64),
        size: bytes.byteLength,
        created: true,
      });
    },
  };
  const handler = new RefreshSourceLogosHandler(
    fakeUpstreams({ logos: { fetch } }),
    objects,
    store,
    new FixedClock(NOW),
  );
  return { store, keys, result: handler.handle({}, testContext()) };
}

describe('RefreshSourceLogosHandler', () => {
  it('stores each bank’s checked logo under its own key, and keeps going past a failure', async () => {
    const { store, keys, result } = run((identity) => {
      switch (identity.source) {
        case 'worldbank':
          return Promise.resolve(served(identity, PNG, 'page'));
        case 'ebrd':
          return Promise.resolve(served(identity, WHITE_MARK, 'fallback'));
        case 'adb':
          return Promise.reject(new UpstreamHttpError('adb', identity.logo.pageUrl, 503));
        case 'aiib':
          return Promise.reject(new UpstreamHttpError('aiib', identity.logo.pageUrl, 503));
      }
    });

    expect(await result).toMatchObject({
      changed: ['worldbank', 'ebrd'],
      fromFallback: ['ebrd'],
      failed: [expect.stringMatching(/^adb: /u), expect.stringMatching(/^aiib: /u)],
    });
    expect(keys).toEqual([
      `logos/worldbank/${'b'.repeat(64)}.png`,
      `logos/ebrd/${'b'.repeat(64)}.svg`,
    ]);
    expect(store.saved.get('worldbank')).toMatchObject({
      contentType: 'image/png',
      located: 'page',
    });
    expect(store.saved.get('ebrd')).toMatchObject({
      contentType: 'image/svg+xml',
      located: 'fallback',
      problem: 'the page names no logo',
    });
    expect(store.failures.get('adb')).toContain('503');
  });

  it('refuses a page served in place of a logo, and records why', async () => {
    const page = new TextEncoder().encode('<!doctype html><title>Moved</title>');
    const { store, result } = run((identity) => Promise.resolve(served(identity, page, 'page')));

    expect(await result).toMatchObject({ changed: [], unchanged: [] });
    expect(store.saved.size).toBe(0);
    expect(store.failures.get('worldbank')).toMatch(/not_an_image$/u);
    expect(store.failures.get('ebrd')).toMatch(/not_an_image$/u);
  });
});
