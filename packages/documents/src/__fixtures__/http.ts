import { MockAgent } from 'undici';

import { DocumentFetcher, type DocumentFetcherOptions } from '../fetch/fetcher.js';
import type { Resolver, VettedTarget } from '../fetch/target.js';

/**
 * A resolver over a fixed table. Values may be a list, or a function of the
 * call count (to model a name whose answer changes between hops — rebinding).
 */
export type ResolverTable = Readonly<Record<string, readonly string[] | ((call: number) => readonly string[])>>;

export function resolverOf(table: ResolverTable): Resolver & { readonly calls: string[] } {
  const calls: string[] = [];
  const resolve = (hostname: string): Promise<{ address: string; family: 4 | 6 }[]> => {
    calls.push(hostname);
    const entry = table[hostname];
    if (entry === undefined) {
      return Promise.reject(Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { code: 'ENOTFOUND' }));
    }
    const count = calls.filter((name) => name === hostname).length;
    const addresses = typeof entry === 'function' ? entry(count) : entry;
    return Promise.resolve(addresses.map((address) => ({ address, family: address.includes(':') ? (6 as const) : (4 as const) })));
  };
  return Object.assign(resolve, { calls });
}

export interface MockedFetcher {
  readonly agent: MockAgent;
  readonly fetcher: DocumentFetcher;
  /** Every hop the fetcher vetted and connected, in order. */
  readonly targets: VettedTarget[];
  readonly resolver: ReturnType<typeof resolverOf>;
}

/**
 * A fetcher whose DNS is a table and whose sockets are undici's MockAgent.
 * The real vetting, redirect and body logic runs; only the wire is fake.
 */
export function mockedFetcher(table: ResolverTable, options: Partial<DocumentFetcherOptions> = {}): MockedFetcher {
  const agent = new MockAgent();
  agent.disableNetConnect();
  const targets: VettedTarget[] = [];
  const resolver = resolverOf(table);
  const fetcher = new DocumentFetcher({
    userAgent: 'PintellTest/1.0',
    resolver,
    connect: (target) => {
      targets.push(target);
      return { dispatcher: agent, release: () => Promise.resolve() };
    },
    ...options,
  });
  return { agent, fetcher, targets, resolver };
}

/** A tiny but real PDF header; the fetcher only sniffs, it does not parse. */
export const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n', 'latin1');
