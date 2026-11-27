import { z } from 'zod';

import {
  type DecodoConfig,
  checkDecodoEnv,
  decodoConfigFrom,
  decodoEnvSchema,
  decodoProxies,
} from './decodo.js';
import { type ProxyEndpoint, ProxyError } from './proxy-endpoint.js';
import { type WebshareConfig, webshareConfigFrom, webshareEnvSchema } from './webshare-config.js';
import { loadWebshareProxies } from './webshare-list.js';

/** Every variable the proxy pool reads; spread into a larger environment schema. */
export const proxyEnvSchema = z.object({
  ...webshareEnvSchema.shape,
  ...decodoEnvSchema.shape,
});
type ProxyEnv = z.output<typeof proxyEnvSchema>;

/** The cross-variable rules of `proxyEnvSchema`, for a schema's `superRefine`. */
export const checkProxyEnv = checkDecodoEnv;

/**
 * The proxies requests may leave through and how one operation rotates across
 * them. Each provider is optional; with both, their proxies form one pool.
 */
export interface ProxyConfig {
  readonly webshare: WebshareConfig | undefined;
  readonly decodo: DecodoConfig | undefined;
  /** Distinct exits one operation may try, never more than the pool holds. */
  readonly maxAttempts: number;
  /** How long a blocked exit rests. */
  readonly cooldownMs: number;
  /** Pause before the next exit. */
  readonly retryDelayMs: number;
}

/** The pool a validated environment configures, or undefined when it names no provider. */
export function proxyConfigFrom(env: ProxyEnv): ProxyConfig | undefined {
  const webshare = webshareConfigFrom(env);
  const decodo = decodoConfigFrom(env);
  if (webshare === undefined && decodo === undefined) {
    return undefined;
  }
  return {
    webshare,
    decodo,
    maxAttempts: env.WEBSHARE_MAX_ATTEMPTS,
    cooldownMs: env.WEBSHARE_COOLDOWN_MS,
    retryDelayMs: env.WEBSHARE_RETRY_DELAY_MS,
  };
}

/**
 * `proxyConfigFrom` for a script that reads `process.env` itself. A blank
 * value is an unset one, as in the worker's environment parser. A refusal
 * names the variables at fault and none of their values.
 */
export function loadProxyConfig(env: NodeJS.ProcessEnv): ProxyConfig | undefined {
  const present: Record<string, string> = {};
  for (const variable of Object.keys(proxyEnvSchema.shape)) {
    const value = env[variable]?.trim();
    if (value !== undefined && value !== '') {
      present[variable] = value;
    }
  }
  const parsed = proxyEnvSchema.superRefine(checkProxyEnv).safeParse(present);
  if (!parsed.success) {
    const variables = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))];
    throw new ProxyError(`invalid proxy environment configuration: ${variables.join(', ')}`);
  }
  return proxyConfigFrom(parsed.data);
}

/**
 * Every configured provider's proxies as one list, the providers alternating:
 * the pool moves to the next entry when an exit is blocked, so a provider that
 * stops answering costs every other attempt, not a run of them. A provider
 * that cannot list its proxies fails the load, naming itself: a configured
 * provider is never dropped silently.
 */
export async function loadProxies(
  config: ProxyConfig,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<ProxyEndpoint[]> {
  const lists: ProxyEndpoint[][] = [];
  if (config.webshare !== undefined) {
    lists.push(await loadWebshareProxies(config.webshare, signal, fetcher));
  }
  if (config.decodo !== undefined) {
    lists.push(decodoProxies(config.decodo));
  }
  return interleave(lists);
}

/** Round-robin merge: the first of each list, then the second of each, and so on. */
export function interleave<T>(lists: readonly (readonly T[])[]): T[] {
  const merged: T[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let index = 0; index < longest; index += 1) {
    for (const list of lists) {
      const item = list[index];
      if (item !== undefined) {
        merged.push(item);
      }
    }
  }
  return merged;
}

/** How requests leave, for a startup log: `direct`, `webshare`, `decodo` or `webshare+decodo`. */
export function proxyTransport(config: ProxyConfig | undefined): string {
  const providers = [
    ...(config?.webshare === undefined ? [] : ['webshare']),
    ...(config?.decodo === undefined ? [] : ['decodo']),
  ];
  return providers.length === 0 ? 'direct' : providers.join('+');
}
