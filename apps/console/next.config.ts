import { existsSync } from 'node:fs';
import path from 'node:path';

import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

/**
 * The repository root (where the workspace lockfile lives). Standalone output traces
 * workspace packages from here; Turbopack needs the same root to resolve them. Found by
 * walking up rather than from `import.meta`, because Next loads this file either as native
 * ESM or through its CommonJS transpiler depending on the Node version.
 */
function findRepositoryRoot(start: string): string {
  let directory = start;
  while (!existsSync(path.join(directory, 'bun.lock'))) {
    const parent = path.dirname(directory);
    if (parent === directory) {
      throw new Error(`No bun.lock found above ${start}`);
    }
    directory = parent;
  }
  return directory;
}

const repositoryRoot = findRepositoryRoot(process.cwd());

/**
 * Headers every response carries. The Content-Security-Policy of pages is set per request
 * in `src/proxy.ts` because it needs a fresh nonce; route handlers, which the proxy skips,
 * get a policy that allows nothing.
 */
const SECURITY_HEADERS = [
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  // Clerk may open an OAuth provider in a popup; everything else stays isolated.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  },
];

const API_ROUTE_HEADERS = [
  { key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: repositoryRoot,
  turbopack: { root: repositoryRoot },
  reactStrictMode: true,
  poweredByHeader: false,
  headers() {
    return Promise.resolve([
      { source: '/:path*', headers: SECURITY_HEADERS },
      { source: '/api/:path*', headers: API_ROUTE_HEADERS },
    ]);
  },
};

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const authToken = process.env.SENTRY_AUTH_TOKEN;
const uploadSourceMaps = authToken !== undefined && authToken !== '';

export default withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken,
  // Source maps are uploaded only by the image build, which has the token, and
  // deleted afterwards so they are never served.
  sourcemaps: {
    upload: uploadSourceMaps,
    injectDebugIds: uploadSourceMaps,
    delete: true,
  },
  widenClientFileUpload: true,
  silent: process.env.CI === undefined,
  telemetry: false,
});
