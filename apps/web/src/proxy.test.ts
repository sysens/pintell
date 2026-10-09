import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { describe, expect, it, vi } from 'vitest';

import { config } from './proxy';

// Only the exported matcher is under test; the handlers it wires up are not run.
vi.mock('@clerk/nextjs/server', () => ({ clerkMiddleware: vi.fn() }));
vi.mock('next-intl/middleware', () => ({ default: vi.fn() }));

/** Whether Next runs the proxy for a URL, through Next's own matcher compiler. */
function proxied(path: string): boolean {
  return unstable_doesMiddlewareMatch({ config, url: `https://pintell.test${path}` });
}

describe('proxy matcher', () => {
  it('skips Next internals, generated icons, the health check and static files', () => {
    for (const path of [
      '/_next/static/chunks/app.js',
      '/_next/static/css/app.css',
      '/_next/image',
      '/favicon.ico',
      '/icon',
      '/apple-icon',
      '/api/health',
      '/robots.txt',
      '/sitemap.xml',
      '/manifest.webmanifest',
      '/pdf.worker.min.js.map',
      '/fonts/inter.woff2',
    ]) {
      expect(proxied(path), path).toBe(false);
    }
  });

  it('runs for every page, including ids and slugs with dots that look like file extensions', () => {
    for (const path of [
      '/',
      '/en',
      '/uz/tenders',
      '/en/tenders/abc.def/slug',
      '/en/tenders/WB.map.1/road-works',
      '/ru/tenders/ADB.docs-2026/terms.txt-like',
      '/en/tenders/OP.png.7/compliance',
      '/en/tenders/x.js/y',
      '/en/data.json',
      '/__clerk/v1/client',
    ]) {
      expect(proxied(path), path).toBe(true);
    }
  });
});
