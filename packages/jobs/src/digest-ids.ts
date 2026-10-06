import { createHash } from 'node:crypto';

/** Stable digest of an id list, independent of order: a dedupe key for a batch. */
export function digestIds(ids: readonly string[]): string {
  return createHash('sha256')
    .update([...ids].sort().join('\n'))
    .digest('hex')
    .slice(0, 16);
}
