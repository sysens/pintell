import type { ProfileRecord, ProfileValue } from '@pintell/contracts';

function canonical(value: ProfileValue): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => JSON.stringify(entry)).join(',')}]`;
  }
  return `{"amount":${JSON.stringify(value.amount)},"currency":${JSON.stringify(value.currency)}}`;
}

/**
 * A record's identity for a similarity judgement: a hash of its fields in key
 * order. Records have no ids of their own, and a judgement must not outlive
 * an edit — change a project's description and it is judged again.
 */
export function recordFingerprint(record: ProfileRecord): string {
  const text = Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(record[key] ?? null)}`)
    .join(',');
  // FNV-1a, 32 bits: one organization's records are few, and a collision only
  // lets one record borrow another's judgement for the same criterion.
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
