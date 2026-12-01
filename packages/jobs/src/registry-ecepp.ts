import { digestIds } from './digest-ids.js';
import { defineJob } from './job-definition.js';
import { captureEbrdFilesPayload } from './payloads/ingest.js';

/**
 * `capture-ebrd-files` (docs/ECEPP-OPPORTUNITY.md, "Mirrored notices"), kept
 * apart from the main registry and spread into it beside the EBRD sync.
 *
 * On the ingest queue with `sync-ebrd`: one worker process holds one ECEPP
 * session, and the account allows one session at a time. The schedule is the
 * retry, so a run that could not sign in is not repeated by BullMQ (each
 * repeat would ask ECEPP for another emailed code).
 */
export const ECEPP_FILE_JOBS = {
  'capture-ebrd-files': defineJob({
    queue: 'ingest',
    payload: captureEbrdFilesPayload,
    dedupe: (p) => [p.noticeIds === undefined ? 'due' : digestIds(p.noticeIds)],
    overrides: { attempts: 1 },
  }),
};
