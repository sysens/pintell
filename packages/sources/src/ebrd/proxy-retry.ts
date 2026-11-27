import { ensureError } from '@pintell/contracts';

import { UpstreamHttpError, UpstreamTransportError } from '../errors.js';
import { type ProxyEndpoint, exitKey } from '../proxy/proxy-endpoint.js';
import type { ProxyPool } from '../proxy/proxy-pool.js';
import { type Sleep, realSleep } from '../http/timing.js';

export interface EbrdProxyRetryOptions {
  readonly maxAttempts: number;
  readonly retryDelayMs: number;
  readonly onRotate?: (proxy: ProxyEndpoint, attempt: number, reason: string) => void;
  readonly sleep?: Sleep;
}

/** Rotating a connection must never retry invalid credentials or a malformed table. */
export function ebrdProxyFailureReason(error: Error): string | null {
  if (error instanceof UpstreamHttpError && (error.status === 403 || error.status === 429)) {
    return `HTTP ${error.status}`;
  }
  if (
    error instanceof UpstreamTransportError &&
    (error.reason === 'network' || error.reason === 'timeout')
  ) {
    return error.reason;
  }
  return null;
}

export async function withEbrdProxyRotation<T>(
  pool: ProxyPool,
  operation: (proxy: ProxyEndpoint, attempt: number) => Promise<T>,
  options: EbrdProxyRetryOptions,
  signal?: AbortSignal,
): Promise<T> {
  const attempted = new Set<string>();
  const sleep = options.sleep ?? realSleep;
  const limit = Math.min(options.maxAttempts, pool.size);
  let lastError: Error | undefined;
  for (let attempt = 1; attempt <= limit; attempt += 1) {
    signal?.throwIfAborted();
    let proxy: ProxyEndpoint;
    try {
      proxy = pool.select(attempted);
    } catch {
      if (lastError !== undefined) {
        throw lastError;
      }
      throw new Error('No proxy exit is currently available');
    }
    attempted.add(exitKey(proxy));
    try {
      return await operation(proxy, attempt);
    } catch (caught) {
      signal?.throwIfAborted();
      const error = ensureError(caught);
      const reason = ebrdProxyFailureReason(error);
      if (reason === null) {
        throw error;
      }
      lastError = error;
      pool.block(proxy);
      options.onRotate?.(proxy, attempt, reason);
      if (attempt < limit) {
        await sleep(options.retryDelayMs, signal);
      }
    }
  }
  throw lastError ?? new Error('Proxy attempt limit must be positive');
}
