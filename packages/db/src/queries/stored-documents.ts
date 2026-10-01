import { isNotNull, sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { documents } from '../schema/documents.js';

/**
 * Bytes the stored documents take in object storage. Objects are
 * content-addressed, so a file several rows share is counted once.
 */
export async function storedDocumentBytes(db: Executor): Promise<number> {
  const perObject = db
    .select({ bytes: sql<number>`max(${documents.sizeBytes})`.as('bytes') })
    .from(documents)
    .where(isNotNull(documents.storageKey))
    .groupBy(documents.storageKey)
    .as('per_object');
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${perObject.bytes}), 0)` })
    .from(perObject);
  return Number(row?.total ?? 0);
}
