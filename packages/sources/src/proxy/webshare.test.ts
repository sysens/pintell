import { describe, expect, it } from 'vitest';

import { loadProxyConfig } from './proxy-config.js';
import { ProxyPool } from './proxy-pool.js';
import { type WebshareConfig, parseWebshareProxyFile } from './webshare-config.js';
import { loadWebshareProxies, webshareApiUrl } from './webshare-list.js';

const LIST = '31.59.20.176:6754:test-user:test-password\n45.38.107.97:6014:test-user:test-password';
const proxies = parseWebshareProxyFile(LIST);
const config: WebshareConfig = { filePath: undefined, apiKey: 'test-api-key' };
const page = (next: string | null = null): string =>
  JSON.stringify({
    next,
    results: proxies.map((proxy) => ({
      proxy_address: proxy.host,
      port: proxy.port,
      username: proxy.username,
      password: proxy.password,
      valid: true,
    })),
  });

describe('Webshare proxy configuration', () => {
  it('parses download records, including BOM, CRLF and password colons', () => {
    const list = parseWebshareProxyFile('\uFEFF31.59.20.176:6754:test-user:password:part\r\n');
    expect(list[0]).toEqual({
      host: '31.59.20.176',
      port: 6754,
      username: 'test-user',
      password: 'password:part',
    });
  });

  it.each([
    '',
    'not-an-ip:80:user:secret',
    '31.59.20.176:0:user:secret',
    '31.59.20.176:80:user:',
    LIST + '\n' + LIST,
  ])('rejects malformed and duplicate lists without printing secrets', (text) => {
    expect(() => parseWebshareProxyFile(text)).toThrow(/proxy|endpoint/u);
    try {
      parseWebshareProxyFile(text);
    } catch (error) {
      expect(error instanceof Error ? error.message : '').not.toContain('secret');
    }
  });

  it('keeps configuration optional and validates retry bounds', () => {
    expect(loadProxyConfig({})).toBeUndefined();
    expect(() => loadProxyConfig({ WEBSHARE_API_KEY: 'key', WEBSHARE_MAX_ATTEMPTS: '0' })).toThrow(
      /configuration: WEBSHARE_MAX_ATTEMPTS/u,
    );
    expect(loadProxyConfig({ WEBSHARE_API_KEY: 'key' })).toMatchObject({
      webshare: { apiKey: 'key', filePath: undefined },
      decodo: undefined,
      maxAttempts: 10,
    });
  });
});

describe('Webshare API list', () => {
  it('authenticates and follows same-origin pagination', async () => {
    let calls = 0;
    const fetcher: typeof fetch = (input, options) => {
      calls += 1;
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      expect(url).toContain('/api/v2/proxy/list/');
      expect(options?.headers).toEqual({ authorization: 'Token test-api-key' });
      expect(options?.redirect).toBe('error');
      return Promise.resolve(new Response(page(calls === 1 ? '/api/v2/proxy/list/?page=2' : null)));
    };
    expect(await loadWebshareProxies(config, undefined, fetcher)).toEqual(proxies);
    expect(calls).toBe(2);
  });

  it.each([
    'https://evil.example/api/v2/proxy/list/',
    'http://proxy.webshare.io/api/v2/proxy/list/',
    'https://proxy.webshare.io/account/',
    'https://secret@proxy.webshare.io/api/v2/proxy/list/',
  ])('rejects unsafe pagination destinations: %s', (url) => {
    expect(() => webshareApiUrl(url)).toThrow(/unsafe/u);
  });

  it('rejects unauthorized responses without exposing the API body', async () => {
    const fetcher: typeof fetch = () =>
      Promise.resolve(new Response('test-api-key', { status: 401 }));
    await expect(loadWebshareProxies(config, undefined, fetcher)).rejects.toThrow('HTTP 401');
  });

  it('rejects invalid or oversized API bodies', async () => {
    const invalid: typeof fetch = () => Promise.resolve(new Response('{broken-json'));
    await expect(loadWebshareProxies(config, undefined, invalid)).rejects.toThrow(/invalid/u);
    const oversized: typeof fetch = () => Promise.resolve(new Response('x'.repeat(1_048_577)));
    await expect(loadWebshareProxies(config, undefined, oversized)).rejects.toThrow(/size limit/u);
  });
});

describe('Webshare IP pool', () => {
  it('keeps a successful IP and skips a blocked one until cooldown expires', () => {
    let time = 1000;
    const pool = new ProxyPool(proxies, 5000, () => new Date(time));
    const first = pool.select();
    expect(pool.select()).toBe(first);
    pool.block(first);
    expect(pool.select().host).toBe('45.38.107.97');
    pool.block(pool.select());
    expect(() => pool.select()).toThrow(/cooling/u);
    time += 5000;
    expect(pool.select().host).toBe('31.59.20.176');
  });

  it('does not select an IP already attempted in the operation', () => {
    const pool = new ProxyPool(proxies);
    expect(pool.select(new Set(['31.59.20.176'])).host).toBe('45.38.107.97');
  });
});
