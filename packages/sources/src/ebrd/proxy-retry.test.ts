import { describe, expect, it } from 'vitest';

import { UpstreamHttpError, UpstreamParseError, UpstreamTransportError } from '../errors.js';
import { decodoProxies } from '../proxy/decodo.js';
import { ProxyPool } from '../proxy/proxy-pool.js';
import { parseWebshareProxyFile } from '../proxy/webshare-config.js';
import { withEbrdProxyRotation } from './proxy-retry.js';

const URL = 'https://ecepp.ebrd.com/delta/noticeSearchResults.html';
const proxies = parseWebshareProxyFile(
  '31.59.20.176:6754:user:password\n45.38.107.97:6014:user:password',
);
const options = {
  maxAttempts: 10,
  retryDelayMs: 2000,
  sleep: (): Promise<void> => Promise.resolve(),
};

describe('ECEPP proxy rotation', () => {
  it.each([403, 429])('rotates HTTP %s to a different IP', async (status) => {
    const seen: string[] = [];
    const result = await withEbrdProxyRotation(
      new ProxyPool(proxies),
      (proxy) => {
        seen.push(proxy.host);
        return seen.length === 1
          ? Promise.reject(new UpstreamHttpError('ebrd', URL, status))
          : Promise.resolve('opened');
      },
      options,
    );
    expect(result).toBe('opened');
    expect(seen).toEqual(['31.59.20.176', '45.38.107.97']);
  });

  it('rotates across the ports of one gateway host, each a different IP', async () => {
    const gateway = decodoProxies({
      host: 'dc.decodo.com',
      firstPort: 10001,
      count: 3,
      username: 'user',
      password: 'password',
    });
    const seen: number[] = [];
    const result = await withEbrdProxyRotation(
      new ProxyPool(gateway),
      (proxy) => {
        seen.push(proxy.port);
        return seen.length < 3
          ? Promise.reject(new UpstreamHttpError('ebrd', URL, 403))
          : Promise.resolve('opened');
      },
      options,
    );
    expect(result).toBe('opened');
    expect(seen).toEqual([10001, 10002, 10003]);
  });

  it('tries each IP only once and preserves the final failure', async () => {
    let calls = 0;
    await expect(
      withEbrdProxyRotation(
        new ProxyPool(proxies),
        () => {
          calls += 1;
          return Promise.reject(new UpstreamTransportError('ebrd', URL, 'timeout'));
        },
        options,
      ),
    ).rejects.toMatchObject({ reason: 'timeout' });
    expect(calls).toBe(2);
  });

  it.each([
    new UpstreamParseError('ebrd', 'login', 'invalid credentials'),
    new UpstreamHttpError('ebrd', URL, 404),
    new UpstreamHttpError('ebrd', URL, 407),
  ])('does not rotate non-IP failures', async (error) => {
    let calls = 0;
    await expect(
      withEbrdProxyRotation(
        new ProxyPool(proxies),
        () => {
          calls += 1;
          return Promise.reject(error);
        },
        options,
      ),
    ).rejects.toBe(error);
    expect(calls).toBe(1);
  });

  it('respects a smaller attempt limit', async () => {
    let calls = 0;
    await expect(
      withEbrdProxyRotation(
        new ProxyPool(proxies),
        () => {
          calls += 1;
          return Promise.reject(new UpstreamHttpError('ebrd', URL, 403));
        },
        { ...options, maxAttempts: 1 },
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(calls).toBe(1);
  });

  it('cancels without starting another request', async () => {
    let calls = 0;
    await expect(
      withEbrdProxyRotation(
        new ProxyPool(proxies),
        () => {
          calls += 1;
          return Promise.resolve('opened');
        },
        options,
        AbortSignal.abort(),
      ),
    ).rejects.toThrow();
    expect(calls).toBe(0);
  });
});
