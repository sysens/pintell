import { createHash } from 'node:crypto';

import type { JsonValue } from '@pintell/contracts';

/**
 * Redis key scheme of the response cache (shared contract with the worker):
 *
 *   pintell:cache:tag:<tag>                          integer version; INCR invalidates
 *   pintell:cache:<namespace>:<tag>.<v>,…:<sha256>   one cached JSON value, with a TTL
 *
 * An entry's key embeds the current version of every tag it depends on, so bumping
 * a tag makes all its entries unreachable at once (they expire on their own TTL).
 * The worker runs `INCR pintell:cache:tag:tenders` after each sync.
 */
export const CACHE_KEY_PREFIX = 'pintell:cache';
export const CACHE_TAG_KEY_PREFIX = `${CACHE_KEY_PREFIX}:tag:`;

/** Tags in use. A tag names a data set whose change invalidates everything derived from it. */
export const CACHE_TAGS = {
  /** Notices, projects, awards and their facets; bumped by the worker after every sync. */
  tenders: 'tenders',
  /** Expert directory and taxonomy; bumped by console edits. */
  experts: 'experts',
} as const;
export type CacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];

const NAMESPACE = /^[a-z][a-z0-9-]*(?::[a-z][a-z0-9-]*)*$/;

export function cacheTagKey(tag: CacheTag): string {
  return `${CACHE_TAG_KEY_PREFIX}${tag}`;
}

/** JSON with object keys sorted, so equal filters hash equally whatever their key order. */
export function stableStringify(value: JsonValue): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.keys(value)
      .sort()
      .flatMap((key) => {
        const item = value[key];
        return item === undefined ? [] : [`${JSON.stringify(key)}:${stableStringify(item)}`];
      });
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

export function cacheEntryKey(
  namespace: string,
  key: JsonValue,
  tagVersions: readonly (readonly [CacheTag, number])[],
): string {
  if (!NAMESPACE.test(namespace)) {
    throw new RangeError(`Invalid cache namespace "${namespace}"`);
  }
  const stamp = tagVersions.map(([tag, version]) => `${tag}.${version}`).join(',');
  const digest = createHash('sha256').update(stableStringify(key)).digest('hex').slice(0, 32);
  return `${CACHE_KEY_PREFIX}:${namespace}:${stamp}:${digest}`;
}
