import type { LookupFunction } from 'node:net';

import { Agent, type Dispatcher } from 'undici';

import type { VettedTarget } from './target.js';

export interface ConnectionLimits {
  readonly connectTimeoutMs: number;
  readonly headersTimeoutMs: number;
  /** Longest silence between two body chunks. */
  readonly bodyTimeoutMs: number;
  readonly maxBytes: number;
}

/**
 * A `lookup` that answers with the vetted address and nothing else.
 *
 * This is what closes the DNS-rebinding window: the address was checked once,
 * and a second resolution by the socket layer — which an attacker's resolver
 * could answer differently — never happens. It still honours `options.all`,
 * which Node's happy-eyeballs connect path requests. A hostname other than the
 * vetted one is refused, so the agent cannot be reused for another host.
 */
export function pinnedLookup(
  target: Pick<VettedTarget, 'hostname' | 'address' | 'family'>,
): LookupFunction {
  return (hostname, options, callback) => {
    if (hostname.toLowerCase() !== target.hostname.toLowerCase()) {
      const error: NodeJS.ErrnoException = new Error(
        `lookup for ${hostname} on a connection pinned to ${target.hostname}`,
      );
      error.code = 'ENOTFOUND';
      callback(error, '', 0);
      return;
    }
    if (options.all === true) {
      callback(null, [{ address: target.address, family: target.family }]);
    } else {
      callback(null, target.address, target.family);
    }
  };
}

/**
 * An undici dispatcher whose every connection goes to the vetted address.
 *
 * TLS still verifies the certificate against the hostname (SNI and identity
 * come from the URL, only the address is fixed), so pinning never weakens
 * HTTPS. One agent serves one hop and is destroyed after it: no pooled socket
 * outlives the check that justified it.
 */
export function createPinnedDispatcher(target: VettedTarget, limits: ConnectionLimits): Dispatcher {
  return new Agent({
    connect: { lookup: pinnedLookup(target), timeout: limits.connectTimeoutMs },
    headersTimeout: limits.headersTimeoutMs,
    bodyTimeout: limits.bodyTimeoutMs,
    maxResponseSize: limits.maxBytes,
    connections: 1,
  });
}
