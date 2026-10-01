import { ProxyAgent } from 'undici';

import { WebshareProxyPool } from '../proxy/proxy-pool.js';
import type { WebshareConfig, WebshareProxy } from '../proxy/webshare-config.js';
import { WebshareError } from '../proxy/webshare-config.js';
import { loadWebshareProxies } from '../proxy/webshare-list.js';
import { EbrdClient } from './client.js';
import type { EbrdConfig } from './config.js';
import type { EbrdDetail } from './detail-parser.js';
import type { EbrdRow } from './listing-parser.js';
import { withEbrdProxyRotation } from './proxy-retry.js';

interface ProxiedClient {
  readonly agent: ProxyAgent;
  readonly client: EbrdClient;
}

/** The worker's read-only listing/detail adapter shares IP cooldowns for its lifetime. */
export class EbrdProxyClient implements Pick<
  EbrdClient,
  'fetchListing' | 'fetchDetail' | 'noticeUrl'
> {
  private pool: Promise<WebshareProxyPool> | undefined;
  private readonly clients = new Map<string, ProxiedClient>();
  private closed = false;

  constructor(
    private readonly config: EbrdConfig,
    private readonly webshare: WebshareConfig,
  ) {
    if (process.versions.bun !== undefined) {
      throw new WebshareError(
        'HTTP proxy transport requires the worker Node.js runtime; use ebrd:opportunity for Bun browser navigation',
      );
    }
  }

  noticeUrl(id: string): string {
    return this.config.noticeUrlTemplate.replace('{id}', encodeURIComponent(id));
  }

  fetchListing(signal?: AbortSignal): Promise<EbrdRow[]> {
    return this.run((client) => client.fetchListing(signal), signal);
  }

  fetchDetail(id: string, signal?: AbortSignal): Promise<EbrdDetail> {
    return this.run((client) => client.fetchDetail(id, signal), signal);
  }

  async close(): Promise<void> {
    this.closed = true;
    await Promise.all([...this.clients.values()].map(({ agent }) => agent.close()));
    this.clients.clear();
  }

  private async run<T>(
    operation: (client: EbrdClient) => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    if (this.closed) {
      throw new Error('EBRD proxy client is closed');
    }
    signal?.throwIfAborted();
    this.pool ??= loadWebshareProxies(this.webshare, signal)
      .then((proxies) => new WebshareProxyPool(proxies, this.webshare.cooldownMs))
      .catch((error) => {
        this.pool = undefined;
        throw error;
      });
    return withEbrdProxyRotation(
      await this.pool,
      (proxy) => {
        if (this.closed) {
          throw new Error('EBRD proxy client is closed');
        }
        return operation(this.clientFor(proxy));
      },
      {
        maxAttempts: this.webshare.maxAttempts,
        retryDelayMs: this.webshare.retryDelayMs,
      },
      signal,
    );
  }

  private clientFor(proxy: WebshareProxy): EbrdClient {
    const key = `${proxy.host}:${proxy.port}`;
    const cached = this.clients.get(key);
    if (cached !== undefined) {
      return cached.client;
    }
    const agent = new ProxyAgent({
      uri: `http://${proxy.host}:${proxy.port}`,
      token: `Basic ${Buffer.from(`${proxy.username}:${proxy.password}`).toString('base64')}`,
    });
    // One attempt per IP: the pool owns network retries, not the direct client's policy.
    const client = new EbrdClient(this.config, { dispatcher: agent }, true);
    this.clients.set(key, { agent, client });
    return client;
  }
}
