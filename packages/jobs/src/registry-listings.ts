import { digestIds } from './digest-ids.js';
import { defineJob, type JobOverrides } from './job-definition.js';
import {
  captureEbrdFilesPayload,
  syncAdbPayload,
  syncAiibPayload,
  syncEbrdPayload,
} from './payloads/ingest.js';

const listingBackoff: JobOverrides = {
  backoff: { type: 'exponential', delay: 180_000, jitter: 0.2 },
};

/**
 * The listing sources' ingest jobs (ADB, EBRD, AIIB) and the ECEPP section
 * files of mirrored EBRD notices, kept apart from the main registry and spread
 * into it in this order.
 */
export const LISTING_JOBS = {
  // A forced profile refresh is its own work: a waiting routine walk must not swallow it.
  'sync-adb': defineJob({
    queue: 'ingest',
    payload: syncAdbPayload,
    dedupe: (p) => [p.refreshProfiles ? 'refresh' : 'listing'],
    overrides: listingBackoff,
  }),
  'sync-ebrd': defineJob({
    queue: 'ingest',
    payload: syncEbrdPayload,
    dedupe: (p) => [p.refreshProfiles ? 'refresh' : 'listing'],
    overrides: listingBackoff,
  }),
  'sync-aiib': defineJob({
    queue: 'ingest',
    payload: syncAiibPayload,
    dedupe: () => ['*'],
    overrides: listingBackoff,
  }),
  // docs/ECEPP-OPPORTUNITY.md, "Mirrored notices". Beside sync-ebrd on the
  // ingest queue: one worker process holds one ECEPP session, and the account
  // allows one at a time. The schedule is the retry, so a run that could not
  // sign in is not repeated by BullMQ (each repeat asks for another emailed code).
  'capture-ebrd-files': defineJob({
    queue: 'ingest',
    payload: captureEbrdFilesPayload,
    dedupe: (p) => [p.noticeIds === undefined ? 'due' : digestIds(p.noticeIds)],
    overrides: { attempts: 1 },
  }),
};
