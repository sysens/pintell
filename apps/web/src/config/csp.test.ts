import { describe, expect, it } from 'vitest';

import { clerkFrontendApiHost, sentryIngestOrigin } from '@/env/shared';

import { buildContentSecurityPolicy, createNonce, posthogAssetsHost } from './csp';

function directives(policy: string): Map<string, string[]> {
  return new Map(
    policy.split('; ').map((directive) => {
      const [name = '', ...values] = directive.split(' ');
      return [name, values];
    }),
  );
}

describe('content security policy', () => {
  const policy = directives(
    buildContentSecurityPolicy({
      nonce: 'abc123',
      development: false,
      apiOrigin: 'https://api.pintell.test',
      clerkFrontendApi: 'clerk.pintell.test',
      sentryOrigin: 'https://o1.ingest.de.sentry.io',
      posthogHost: 'https://eu.i.posthog.com',
    }),
  );

  it('runs scripts only with the nonce', () => {
    const scripts = policy.get('script-src') ?? [];
    expect(scripts).toContain("'nonce-abc123'");
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
  });

  it('connects only to the API, Clerk, Sentry and PostHog', () => {
    expect(policy.get('connect-src')).toEqual([
      "'self'",
      'https://api.pintell.test',
      'https://clerk.pintell.test',
      'https://o1.ingest.de.sentry.io',
      'https://eu.i.posthog.com',
      'https://eu-assets.i.posthog.com',
    ]);
  });

  it('shows images from the API (bank logos) and the image hosts it names', () => {
    expect(policy.get('img-src')).toEqual([
      "'self'",
      'data:',
      'blob:',
      'https://api.pintell.test',
      'https://img.clerk.com',
      'https://*.scene7.com',
      'https://*.worldbank.org',
    ]);
  });

  it('allows the storage origin for presigned uploads and downloads when configured', () => {
    const withStorage = directives(
      buildContentSecurityPolicy({
        nonce: 'n',
        development: false,
        apiOrigin: 'https://api.pintell.test',
        clerkFrontendApi: null,
        sentryOrigin: null,
        posthogHost: null,
        storageOrigin: 'https://files.pintell.test',
      }),
    );
    expect(withStorage.get('connect-src')).toContain('https://files.pintell.test');
    expect(withStorage.get('img-src')).toContain('https://files.pintell.test');
  });

  it('forbids framing, plugins and foreign form targets', () => {
    expect(policy.get('frame-ancestors')).toEqual(["'none'"]);
    expect(policy.get('object-src')).toEqual(["'none'"]);
    expect(policy.get('form-action')).toEqual(["'self'"]);
    expect(policy.has('upgrade-insecure-requests')).toBe(true);
  });

  it('allows eval and websockets only in development', () => {
    const development = directives(
      buildContentSecurityPolicy({
        nonce: 'n',
        development: true,
        apiOrigin: 'http://localhost:4000',
        clerkFrontendApi: null,
        sentryOrigin: null,
        posthogHost: null,
      }),
    );
    expect(development.get('script-src')).toContain("'unsafe-eval'");
    expect(development.get('connect-src')).toEqual(["'self'", 'http://localhost:4000', 'ws:']);
    expect(development.has('upgrade-insecure-requests')).toBe(false);
  });

  it('derives hosts from configuration', () => {
    expect(clerkFrontendApiHost('pk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk')).toBe(
      'example.clerk.accounts.dev',
    );
    expect(clerkFrontendApiHost('pk_test_!!!')).toBeNull();
    expect(sentryIngestOrigin('https://key@o1.ingest.de.sentry.io/42')).toBe(
      'https://o1.ingest.de.sentry.io',
    );
    expect(posthogAssetsHost('https://us.i.posthog.com')).toBe('https://us-assets.i.posthog.com');
    expect(posthogAssetsHost('https://analytics.example.com')).toBeNull();
  });

  it('creates a fresh, HTML-safe nonce each time', () => {
    const first = createNonce();
    expect(first).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(createNonce()).not.toBe(first);
  });
});
