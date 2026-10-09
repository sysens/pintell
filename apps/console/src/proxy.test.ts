import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { describe, expect, it, vi } from 'vitest';

import { config } from './proxy';

// Only the exported matcher is under test; the handler it wires up is not run.
vi.mock('@clerk/nextjs/server', () => ({ clerkMiddleware: vi.fn() }));
vi.mock('./env', () => ({
  publicEnv: {
    appEnv: 'ci',
    apiUrl: 'http://localhost:4000',
    clerkPublishableKey: 'pk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk',
    storageOrigins: [],
  },
}));

/** Whether Next runs the proxy for a URL, through Next's own matcher compiler. */
function proxied(path: string): boolean {
  return unstable_doesMiddlewareMatch({ config, url: `https://console.pintell.test${path}` });
}

describe('proxy matcher', () => {
  it('skips Next internals, the health check and static files', () => {
    for (const path of [
      '/_next/static/chunks/app.js',
      '/favicon.ico',
      '/api/health',
      '/robots.txt',
    ]) {
      expect(proxied(path), path).toBe(false);
    }
  });

  it('runs for every screen, including ids with dots that look like file extensions', () => {
    for (const path of ['/', '/notices', '/notices/WB.css.1', '/notices/ADB.doc-7/edit']) {
      expect(proxied(path), path).toBe(true);
    }
  });
});
