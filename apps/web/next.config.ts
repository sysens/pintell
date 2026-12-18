import path from 'node:path';

import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

/** The monorepo root: standalone tracing and Turbopack must see the workspace packages. */
const repositoryRoot = path.join(__dirname, '..', '..');

/**
 * Headers that do not vary per request. The Content-Security-Policy does (it
 * carries a nonce), so `src/proxy.ts` sets it on every page response.
 */
const securityHeaders = [
  // Two years, subdomains included; submitted for preload only once every subdomain is HTTPS.
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Older browsers that ignore CSP frame-ancestors.
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  },
  // Clerk may open a pop-up for social sign-in; nothing else needs a cross-origin opener.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: repositoryRoot,
  turbopack: { root: repositoryRoot },
  typedRoutes: true,
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    // Only World Bank staff portraits are remote images; they are rendered
    // unoptimised (hotlinked, never re-hosted), and this list bounds them anyway.
    remotePatterns: [
      { protocol: 'https', hostname: '**.scene7.com' },
      { protocol: 'https', hostname: '**.worldbank.org' },
    ],
  },
  headers() {
    return Promise.resolve([{ source: '/:path*', headers: securityHeaders }]);
  },
};

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;
const uploadSourceMaps = sentryAuthToken !== undefined;

export default withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: sentryAuthToken,
  release: { name: process.env.SENTRY_RELEASE },
  // Source maps are uploaded only when a token is present (the image build),
  // and deleted afterwards so they are never served.
  sourcemaps: { upload: uploadSourceMaps, injectDebugIds: uploadSourceMaps, delete: true },
  widenClientFileUpload: true,
  silent: process.env.CI === undefined,
  telemetry: false,
});
