import type { Executor } from '@pintell/db';
import { mirrorDiscrepancies } from '@pintell/db/schema';

import type { Discrepancy } from './store.js';

/**
 * Upserts each discrepancy (one row per entity, id and field, the newest
 * observation winning) on `db`: the batch's transaction when a write records
 * what it kept or could not apply, so they commit with its cursor.
 */
export async function upsertDiscrepancies(
  db: Executor,
  found: readonly Discrepancy[],
  at: Date,
): Promise<void> {
  // One row per key, the newest observation winning, as the upsert requires.
  const latest = new Map(
    found.map((item) => [`${item.entity}\u0000${item.entityId}\u0000${item.field}`, item]),
  );
  for (const item of latest.values()) {
    const values = {
      localValue: item.local,
      feedValue: item.feed,
      seq: item.seq,
      lastSeenAt: at,
    };
    await db
      .insert(mirrorDiscrepancies)
      .values({
        entity: item.entity,
        entityId: item.entityId,
        field: item.field,
        firstSeenAt: at,
        ...values,
      })
      .onConflictDoUpdate({
        target: [
          mirrorDiscrepancies.entity,
          mirrorDiscrepancies.entityId,
          mirrorDiscrepancies.field,
        ],
        set: values,
      });
  }
}
