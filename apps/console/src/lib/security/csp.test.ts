import { describe, expect, it } from 'vitest';

import { buildContentSecurityPolicy, clerkFrontendApiFromKey, createNonce, originOf } from './csp';

function directives(policy: string): Map<string, string[]> {
  return new Map(
    policy.split('; ').map((directive) => {
      const [name = '', ...sources] = directive.split(' ');
      return [name, sources];
    }),
  );
}

const BASE = {
  nonce: 'abc123==',
  apiOrigin: 'https://api.pintell.example',
  clerkFrontendApi: 'clerk.pintell.example',
  sentryOrigin: 'https://o1.ingest.de.sentry.io',
  storageOrigins: [],
  development: false,
};

describe('buildContentSecurityPolicy', () => {
  it('allows scripts only with the nonce, and never eval in production', () => {
    const scripts = directives(buildContentSecurityPolicy(BASE)).get('script-src') ?? [];
    expect(scripts).toContain("'nonce-abc123=='");
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
  });

  it('connects only to this origin, the API, Clerk and Sentry', () => {
    const connect = directives(buildContentSecurityPolicy(BASE)).get('connect-src') ?? [];
    expect(connect).toEqual(
      expect.arrayContaining([
        "'self'",
        'https://api.pintell.example',
        'https://clerk.pintell.example',
        'https://o1.ingest.de.sentry.io',
      ]),
    );
  });

  it('lets the browser upload to and show images from configured storage only', () => {
    const storage = 'https://pintell.r2.cloudflarestorage.com';
    const policy = directives(buildContentSecurityPolicy({ ...BASE, storageOrigins: [storage] }));
    expect(policy.get('connect-src')).toContain(storage);
    expect(policy.get('img-src')).toContain(storage);
    const closed = directives(buildContentSecurityPolicy(BASE));
    expect(closed.get('img-src')).toEqual(["'self'", 'data:', 'blob:', 'https://img.clerk.com']);
  });

  it('forbids framing, plugins and foreign form targets', () => {
    const policy = directives(buildContentSecurityPolicy(BASE));
    expect(policy.get('frame-ancestors')).toEqual(["'none'"]);
    expect(policy.get('object-src')).toEqual(["'none'"]);
    expect(policy.get('form-action')).toEqual(["'self'"]);
    expect(policy.has('upgrade-insecure-requests')).toBe(true);
  });

  it('relaxes only what next dev needs', () => {
    const policy = directives(
      buildContentSecurityPolicy({ ...BASE, development: true, sentryOrigin: null }),
    );
    expect(policy.get('script-src')).toContain("'unsafe-eval'");
    expect(policy.has('upgrade-insecure-requests')).toBe(false);
    expect(policy.get('connect-src')).not.toContain('https://o1.ingest.de.sentry.io');
  });
});

describe('helpers', () => {
  it('reads the Clerk Frontend API host from a publishable key', () => {
    expect(clerkFrontendApiFromKey(`pk_test_${btoa('example.clerk.accounts.dev$')}`)).toBe(
      'example.clerk.accounts.dev',
    );
    expect(clerkFrontendApiFromKey('pk_test_!!!')).toBeNull();
    expect(clerkFrontendApiFromKey(`pk_live_${btoa('no-dollar-sign')}`)).toBeNull();
  });

  it('creates distinct nonces', () => {
    expect(createNonce()).not.toBe(createNonce());
  });

  it('extracts origins', () => {
    expect(originOf('https://key@o1.ingest.sentry.io/42')).toBe('https://o1.ingest.sentry.io');
    expect(originOf('not a url')).toBeNull();
    expect(originOf(undefined)).toBeNull();
  });
});
