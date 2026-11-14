import { z } from 'zod';

import { jobPayload } from './common.js';

/**
 * What started a pull of the IFI Aggregator's change feed: the fallback
 * schedule, a verified `changes.available` webhook, the previous pull that ran
 * out of its time budget with the feed not yet read to its end, or an operator.
 */
export const MIRROR_PULL_TRIGGERS = ['schedule', 'webhook', 'continuation', 'operator'] as const;
export const mirrorPullTriggerSchema = z.enum(MIRROR_PULL_TRIGGERS);
export type MirrorPullTrigger = z.infer<typeof mirrorPullTriggerSchema>;

/**
 * Pull the feed, apply (write mode) or compare (shadow mode) what it holds,
 * and persist the cursor (docs/MIRROR.md). `reseed` re-reads the list
 * endpoints first, from `since` (an instant) or from the beginning.
 */
export const mirrorPullPayload = jobPayload({
  trigger: mirrorPullTriggerSchema,
  reseed: z.boolean().default(false),
  since: z.iso.datetime().optional(),
});

/** Why a mirrored document's bytes are copied into Pintell's bucket. */
export const MIRROR_BYTES_REASONS = ['eager', 'read'] as const;

/**
 * Copy one mirrored public document's bytes from the aggregator
 * (`documents.content`, decrypted and digest-checked) into Pintell's bucket,
 * content-addressed exactly where the harvest stores them.
 */
export const mirrorDocumentBytesPayload = jobPayload({
  documentId: z.uuid(),
  reason: z.enum(MIRROR_BYTES_REASONS),
});
