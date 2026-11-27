import type * as Undici from 'undici';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProxyConfig } from '../proxy/proxy-config.js';
import { resolveEbrdConfig } from './config.js';
import { EbrdHttpClient } from './http-client.js';

const FILE =
  'https://ecepp.ebrd.com/delta/select/downloadDocument.html?questionId=1&supplierListId=2&pqqId=3&docIndex=0';
const HOSTS = ['10.0.0.1', '10.0.0.2', '10.0.0.3', '10.0.0.4', '10.0.0.5'];

const state = vi.hoisted(() => {
  const connections: string[] = [];
  return { connections };
});
vi.mock('undici', async (original) => {
  const undici = await original<typeof Undici>();
  /** Every proxy reaches a signed-in portal that refuses the listing and drops the file. */
  class FakeProxyAgent extends undici.MockAgent {
    constructor(options: { uri: string }) {
      super();
      state.connections.push(options.uri);
      this.disableNetConnect();
      const portal = this.get('https://ecepp.ebrd.com');
      portal
        .intercept({ path: '/delta/mainMenu.html' })
        .reply(200, '<a href="/delta/logout.jsp">Logout</a>', {
          headers: { 'set-cookie': 'session=valid; Path=/delta; Secure' },
        })
        .persist();
      portal
        .intercept({ path: (path) => path.startsWith('/delta/select/downloadDocument.html') })
        .replyWithError(new Error('socket hang up'))
        .persist();
      portal.intercept({ path: '/delta/noticeSearchResults.html' }).reply(403, '').persist();
    }
  }
  return { ...undici, ProxyAgent: FakeProxyAgent };
});

/** Five proxies, and a pool that would let one operation try all of them. */
const proxy: ProxyConfig = {
  webshare: { filePath: undefined, apiKey: 'test-token' },
  decodo: undefined,
  maxAttempts: 10,
  cooldownMs: 300_000,
  retryDelayMs: 0,
};
let client: EbrdHttpClient;
const rotations: [exit: string, reason: string][] = [];

beforeEach(() => {
  state.connections.length = 0;
  rotations.length = 0;
  vi.stubGlobal('fetch', (): Promise<Response> =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          next: null,
          results: HOSTS.map((proxy_address) => ({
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
  client = new EbrdHttpClient(resolveEbrdConfig({ requestGapMs: 0 }), {
    proxy,
    onRotate: (exit, _attempt, reason) => {
      rotations.push([exit, reason]);
    },
  });
});
afterEach(async () => {
  await client.close();
  vi.unstubAllGlobals();
});

describe('ECEPP files through the proxy pool', () => {
  it('tries a file that cannot be transferred through two proxies, not the whole pool', async () => {
    await expect(client.downloadFile(FILE, undefined, true)).rejects.toMatchObject({
      reason: 'network',
    });
    expect(state.connections).toEqual(['http://10.0.0.1:6754', 'http://10.0.0.2:6754']);
    expect(rotations).toEqual([
      ['10.0.0.1', 'network'],
      ['10.0.0.2', 'network'],
    ]);
  });

  it('still gives a refused page every proxy the pool allows', async () => {
    await expect(client.fetchListing()).rejects.toMatchObject({ status: 403 });
    expect(state.connections).toHaveLength(HOSTS.length);
  });
});
