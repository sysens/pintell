import { createHash } from 'node:crypto';

import type { ExpressionNode } from '@pintell/contracts';
import { criterionFingerprint } from '@pintell/domain/compliance';

/**
 * The stable identity stored as `requirements.criterion_id`: the notice and
 * the criterion's fingerprint (its key and label-free tree), hashed to a
 * fixed width. A re-read that finds the same criterion — in another run, by
 * another layer, with a reworded label — yields the same id, so the vendor's
 * answers (keyed by it) and the operator's review (carried by it) survive
 * the rows being replaced.
 */
export function criterionIdOf(noticeId: string, key: string, expression: ExpressionNode): string {
  return createHash('sha256')
    .update(`${noticeId}\u{0}${criterionFingerprint(key, expression)}`)
    .digest('hex')
    .slice(0, 32);
}
