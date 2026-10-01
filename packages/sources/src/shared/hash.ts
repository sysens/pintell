import { createHash } from 'node:crypto';

import type { JsonValue } from '@pintell/contracts';

/**
 * Serialises a JSON value exactly as the legacy mirror did —
 * `json.dumps(payload, sort_keys=True, ensure_ascii=False)` — so a hash the
 * legacy system stored still matches after cutover and the first run does not
 * rewrite (or, for ADB/EBRD, re-read) every notice it already holds.
 *
 * That means Python's separators (`", "` and `": "`), keys sorted, non-ASCII
 * written as-is, and control characters escaped the way both runtimes agree
 * on. Integers and strings — everything the banks actually send — serialise
 * byte for byte identically; a float such as `1.0` would not, since JavaScript
 * no longer knows it was written with a fraction.
 */
export function canonicalJson(value: JsonValue): string {
  if (value === null) {
    return 'null';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(', ')}]`;
  }
  const entries = Object.keys(value)
    .sort()
    .flatMap((key) => {
      const item = value[key];
      return item === undefined ? [] : [`${JSON.stringify(key)}: ${canonicalJson(item)}`];
    });
  return `{${entries.join(', ')}}`;
}

/** Lower-case hex SHA-256 of a UTF-8 string. */
export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Stable SHA-256 over a payload, ignoring key order. */
export function contentHash(payload: JsonValue): string {
  return sha256Hex(canonicalJson(payload));
}

/**
 * Hash of a listing row alone — the value ADB and EBRD compare before spending
 * a request on the detail page. Wrapped in `{"listing": …}` because that is
 * what the legacy mirror hashed, and its stored hashes should keep matching.
 */
export function listingHash(row: Readonly<Record<string, string>>): string {
  return contentHash({ listing: { ...row } });
}
