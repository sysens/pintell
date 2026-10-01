import { batched } from '@pintell/ai/embeddings';
import type { Executor } from '@pintell/db';

import { awardFlagUpdate, classificationUpdate } from './statements.js';

/** Notice ids per bulk UPDATE, bounding both the parameter list and the time rows stay locked. */
export const STAMP_BATCH_IDS = 1_000;

/**
 * Filter columns re-derived without re-embedding. Legacy had to stamp
 * `is_award` onto 74,000 Qdrant points after the fact because re-running the
 * import to add one boolean would have cost every embedding again; here the
 * columns sit beside the vectors, and each stamp is an UPDATE that rewrites
 * only the rows whose value changes.
 */
async function stampInBatches(
  noticeIds: readonly string[],
  update: (batch: string[]) => Promise<readonly { id: string }[]>,
): Promise<number> {
  let changed = 0;
  for (const batch of batched([...new Set(noticeIds)], STAMP_BATCH_IDS)) {
    changed += (await update(batch)).length;
  }
  return changed;
}

/** See `awardFlagUpdate`. Returns the number of chunk rows whose flag changed. */
export function stampAwardFlags(db: Executor, noticeIds: readonly string[]): Promise<number> {
  return stampInBatches(noticeIds, (batch) => awardFlagUpdate(db, batch).execute());
}

/** See `classificationUpdate`. Returns the number of chunk rows whose labels changed. */
export function stampClassification(db: Executor, noticeIds: readonly string[]): Promise<number> {
  return stampInBatches(noticeIds, (batch) => classificationUpdate(db, batch).execute());
}
