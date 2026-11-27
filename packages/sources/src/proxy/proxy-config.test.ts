import { describe, expect, it } from 'vitest';

import { type DecodoConfig, decodoProxies } from './decodo.js';
import {
  type ProxyConfig,
  interleave,
  loadProxies,
  loadProxyConfig,
  proxyTransport,
} from './proxy-config.js';
import { exitKey } from './proxy-endpoint.js';
import { ProxyPool } from './proxy-pool.js';

const DECODO_ENV = {
  DECODO_USERNAME: 'test-user',
  DECODO_PASSWORD: 'test-secret',
  DECODO_IP_COUNT: '3',
};
const decodo: DecodoConfig = {
  host: 'dc.decodo.com',
  firstPort: 10001,
  count: 3,
  username: 'test-user',
  password: 'test-secret',
};
const rotation = { maxAttempts: 10, cooldownMs: 300_000, retryDelayMs: 2000 };

const websharePage: typeof fetch = () =>
  Promise.resolve(
    new Response(
      JSON.stringify({
        next: null,
        results: ['31.59.20.176', '45.38.107.97'].map((proxy_address) => ({
          proxy_address,
          port: 6754,
          username: 'ws-user',
          password: 'ws-secret',
          valid: true,
        })),
      }),
    ),
  );

describe('Decodo gateway configuration', () => {
  it('reads the gateway with its documented host and first static port', () => {
    expect(loadProxyConfig(DECODO_ENV)).toEqual({ webshare: undefined, decodo, ...rotation });
    expect(
      loadProxyConfig({ ...DECODO_ENV, DECODO_HOST: 'US.Decodo.com', DECODO_FIRST_PORT: '20001' })
        ?.decodo,
    ).toMatchObject({ host: 'us.decodo.com', firstPort: 20001 });
  });

  it('treats blank variables as unset', () => {
    expect(
      loadProxyConfig({ DECODO_USERNAME: ' ', DECODO_PASSWORD: '', WEBSHARE_API_KEY: '' }),
    ).toBeUndefined();
  });

  it.each([
    [{ DECODO_USERNAME: 'test-user', DECODO_PASSWORD: 'test-secret' }, /DECODO_IP_COUNT/u],
    [{ DECODO_IP_COUNT: '3' }, /DECODO_USERNAME, DECODO_PASSWORD/u],
    [{ ...DECODO_ENV, DECODO_IP_COUNT: '0' }, /DECODO_IP_COUNT/u],
    [{ ...DECODO_ENV, DECODO_HOST: 'http://dc.decodo.com' }, /DECODO_HOST/u],
    [{ ...DECODO_ENV, DECODO_FIRST_PORT: '65535' }, /DECODO_IP_COUNT/u],
  ])('names the variable at fault and never a value: %o', (env, variables) => {
    expect(() => loadProxyConfig(env)).toThrow(variables);
    try {
      loadProxyConfig(env);
    } catch (error) {
      expect(error instanceof Error ? error.message : '').not.toContain('test-secret');
    }
  });

  it('lists one endpoint per static IP, on consecutive ports of the gateway', () => {
    expect(decodoProxies(decodo).map((proxy) => `${proxy.host}:${proxy.port}`)).toEqual([
      'dc.decodo.com:10001',
      'dc.decodo.com:10002',
      'dc.decodo.com:10003',
    ]);
    expect(() => decodoProxies({ ...decodo, firstPort: 65_535 })).toThrow(/Decodo/u);
  });
});

describe('proxy exits', () => {
  it('tells an IP address by itself and a gateway by its port', () => {
    expect(exitKey({ host: '31.59.20.176', port: 6754 })).toBe('31.59.20.176');
    expect(exitKey({ host: 'dc.decodo.com', port: 10001 })).toBe('dc.decodo.com:10001');
  });

  it('cools down one gateway port without resting the others', () => {
    const pool = new ProxyPool(decodoProxies(decodo));
    const first = pool.select();
    pool.block(first);
    expect(pool.select().port).toBe(10002);
    expect(pool.select(new Set(['dc.decodo.com:10002'])).port).toBe(10003);
    expect(() => pool.select(new Set(['dc.decodo.com:10002', 'dc.decodo.com:10003']))).toThrow(
      /cooling/u,
    );
  });
});

describe('one pool from every configured provider', () => {
  it('alternates the providers and keeps what is left of the longer list', () => {
    expect(interleave([['a1', 'a2'], ['b1', 'b2', 'b3', 'b4'], []])).toEqual([
      'a1',
      'b1',
      'a2',
      'b2',
      'b3',
      'b4',
    ]);
    expect(interleave([])).toEqual([]);
  });

  it('loads Webshare and Decodo together', async () => {
    const config: ProxyConfig = {
      webshare: { filePath: undefined, apiKey: 'test-api-key' },
      decodo,
      ...rotation,
    };
    const proxies = await loadProxies(config, undefined, websharePage);
    expect(proxies.map(exitKey)).toEqual([
      '31.59.20.176',
      'dc.decodo.com:10001',
      '45.38.107.97',
      'dc.decodo.com:10002',
      'dc.decodo.com:10003',
    ]);
  });

  it('needs no request for Decodo alone', async () => {
    const offline: typeof fetch = () => Promise.reject(new Error('no network in this test'));
    const proxies = await loadProxies(
      { webshare: undefined, decodo, ...rotation },
      undefined,
      offline,
    );
    expect(proxies).toHaveLength(3);
  });

  it('fails the load, naming the provider, when a configured one cannot list its proxies', async () => {
    const suspended: typeof fetch = () => Promise.resolve(new Response('{}', { status: 403 }));
    const config: ProxyConfig = {
      webshare: { filePath: undefined, apiKey: 'test-api-key' },
      decodo,
      ...rotation,
    };
    await expect(loadProxies(config, undefined, suspended)).rejects.toThrow(
      'Webshare: proxy API answered HTTP 403',
    );
  });

  it('names the providers for the startup log', () => {
    expect(proxyTransport(undefined)).toBe('direct');
    expect(proxyTransport(loadProxyConfig({ WEBSHARE_API_KEY: 'key' }))).toBe('webshare');
    expect(proxyTransport(loadProxyConfig(DECODO_ENV))).toBe('decodo');
    expect(proxyTransport(loadProxyConfig({ ...DECODO_ENV, WEBSHARE_API_KEY: 'key' }))).toBe(
      'webshare+decodo',
    );
  });
});
