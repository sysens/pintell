import { defineJob } from './job-definition.js';
import { mirrorDocumentBytesPayload, mirrorPullPayload } from './payloads/mirror.js';

/**
 * The `mirror` queue's jobs (docs/MIRROR.md), kept apart from the main
 * registry and spread into it.
 *
 * `mirror-pull` deduplicates to one waiting and one running pull (the
 * producer's `keepLastIfActive`): a burst of webhooks while a pull runs
 * leaves exactly one pull to follow it. A re-seed is its own work, so a
 * waiting routine pull cannot swallow an operator's re-seed. The schedule is
 * the retry, so a failed pull is not repeated.
 */
export const MIRROR_JOBS = {
  'mirror-pull': defineJob({
    queue: 'mirror',
    payload: mirrorPullPayload,
    dedupe: (p) => [p.reseed ? 'reseed' : 'pull'],
    overrides: { attempts: 1 },
  }),
  'mirror-document-bytes': defineJob({
    queue: 'mirror',
    payload: mirrorDocumentBytesPayload,
    dedupe: (p) => [p.documentId],
  }),
};
