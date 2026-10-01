import { readFileSync } from 'node:fs';
import type * as Undici from 'undici';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { WebshareConfig } from '../proxy/webshare-config.js';
import { resolveEbrdConfig } from './config.js';
import { EbrdProxyClient } from './proxy-client.js';

const state = vi.hoisted(() => {
  const connections: { uri: string; token: string }[] = [];
  return { connections };
});
vi.mock('undici', async (original) => {
  const undici = await original<typeof Undici>();
  class FakeProxyAgent extends undici.MockAgent {
    constructor(options: { uri: string; token: string }) {
      super();
      state.connections.push(options);
      this.disableNetConnect();
      const listing = readFileSync(new URL('./__fixtures__/listing.html', import.meta.url), 'utf8');
      const status = options.uri.includes('31.59.20.176') ? 403 : 200;
      this.get('https://ecepp.ebrd.com')
        .intercept({ path: '/delta/noticeSearchResults.html' })
        .reply(status, listing)
        .persist();
    }
  }
  return { ...undici, ProxyAgent: FakeProxyAgent };
});

const webshare: WebshareConfig = {
  filePath: undefined,
  apiKey: 'test-token',
  maxAttempts: 10,
  cooldownMs: 300000,
  retryDelayMs: 0,
};
let client: EbrdProxyClient;

beforeEach(() => {
  state.connections.length = 0;
  vi.stubGlobal('fetch', (): Promise<Response> =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          next: null,
          results: ['31.59.20.176', '45.38.107.97'].map((proxy_address) => ({
            proxy_address,
            port: 6754,
            username: 'test-user',
            password: 'test-password',
            valid: true,
          })),
        }),
      ),
    ),
  );
  client = new EbrdProxyClient(resolveEbrdConfig({ requestGapMs: 0 }), webshare);
});
afterEach(async () => {
  await client.close();
  vi.unstubAllGlobals();
});

describe('worker EBRD proxy transport', () => {
  it('passes proxy authentication to the dispatcher and rotates a blocked listing', async () => {
    expect(await client.fetchListing()).toHaveLength(3);
    expect(state.connections.map((connection) => connection.uri)).toEqual([
      'http://31.59.20.176:6754',
      'http://45.38.107.97:6754',
    ]);
    expect(state.connections[0]?.token).toBe(
      `Basic ${Buffer.from('test-user:test-password').toString('base64')}`,
    );
    await client.fetchListing();
    expect(state.connections).toHaveLength(2);
  });

  it('refuses a request after shutdown', async () => {
    await client.close();
    await expect(client.fetchListing()).rejects.toThrow(/closed/u);
    expect(state.connections).toHaveLength(0);
  });

  it('rejects cancellation before fetching the proxy list', async () => {
    await expect(client.fetchListing(AbortSignal.abort())).rejects.toThrow();
    expect(state.connections).toHaveLength(0);
  });
});
