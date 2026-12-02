import { digestIds } from './digest-ids.js';
import { defineJob, type JobOverrides } from './job-definition.js';
import {
  computeNeighboursPayload,
  discoverLinksPayload,
  extractNoticePayload,
  extractPendingPayload,
  extractUploadPayload,
  fetchDocumentPayload,
  indexDocumentPayload,
  indexNoticePayload,
  indexPendingPayload,
  processUploadPayload,
  recomputeNeighboursPayload,
  reindexScopePayload,
  summariseNoticePayload,
  judgeSimilarityPayload,
  warmVectorIndexesPayload,
} from './payloads/documents.js';
import {
  backfillFxPayload,
  backfillSlicePayload,
  refreshFxPayload,
  refreshSanctionsPayload,
  refreshSourceLogosPayload,
  syncProjectPayload,
  syncWorldbankPayload,
  syncWorldbankPipelinePayload,
} from './payloads/ingest.js';
import {
  classifyPayload,
  deadlineReminderPayload,
  enrichTeamLeadsPayload,
  enrichWebsitesPayload,
  expireAnswerCachePayload,
  operatorNewOrganizationPayload,
  parseAwardsPayload,
  profileFreshnessPayload,
  pruneOutOfScopePayload,
  mergeCompaniesPayload,
  reclaimTokenReservationsPayload,
  recomputeScoresPayload,
  screenOrganizationsPayload,
  savedSearchDigestPayload,
  syncProjectsPayload,
} from './payloads/operations.js';
import { CONTACT_JOBS } from './registry-contact.js';
import { LISTING_JOBS } from './registry-listings.js';
import { MIRROR_JOBS } from './registry-mirror.js';
import { RADAR_JOBS } from './registry-radar.js';
import { UPLOAD_READING_JOBS } from './registry-uploads.js';

const ALL = '*';
const once: JobOverrides = { attempts: 1 };
/** Sweeps are rescheduled anyway; the schedule is the retry. */
const sweep = () => [] as const;
/** Where a batch chain resumes; its first batch has no cursor. */
const cursor = (afterId: string | undefined): string => afterId ?? 'start';

/**
 * Every job the worker knows, keyed by BullMQ job name. A producer can only
 * enqueue these names, with these payloads, on these queues.
 */
export type { JobOverrides };

export const JOBS = {
  // ingest
  'sync-worldbank': defineJob({
    queue: 'ingest',
    payload: syncWorldbankPayload,
    dedupe: (p) => [p.country ?? ALL, p.methodCode ?? ALL],
  }),
  'sync-worldbank-pipeline': defineJob({
    queue: 'ingest',
    payload: syncWorldbankPipelinePayload,
    dedupe: () => [ALL],
  }),
  ...LISTING_JOBS,
  'backfill-slice': defineJob({
    queue: 'ingest',
    payload: backfillSlicePayload,
    dedupe: (p) => [p.partitionId ?? ALL],
    overrides: once,
  }),
  // Failures are recorded on the project row with their own backoff (L-05).
  'sync-project': defineJob({
    queue: 'ingest',
    payload: syncProjectPayload,
    dedupe: (p) => [p.projectId],
    overrides: once,
  }),
  'refresh-fx': defineJob({
    queue: 'ingest',
    payload: refreshFxPayload,
    dedupe: (p) => [p.date ?? 'latest'],
  }),
  'refresh-sanctions': defineJob({
    queue: 'ingest',
    payload: refreshSanctionsPayload,
    dedupe: () => ['all'],
  }),
  'refresh-source-logos': defineJob({
    queue: 'ingest',
    payload: refreshSourceLogosPayload,
    dedupe: () => ['all'],
  }),
  // harvest
  'discover-links': defineJob({
    queue: 'harvest',
    payload: discoverLinksPayload,
    dedupe: (p) => [p.mode],
    overrides: once,
  }),
  'fetch-document': defineJob({
    queue: 'harvest',
    payload: fetchDocumentPayload,
    dedupe: (p) => [p.documentId],
  }),
  'process-upload': defineJob({
    queue: 'harvest',
    payload: processUploadPayload,
    dedupe: (p) => [p.documentId],
  }),
  // extract
  // A new document's read waits a few minutes for the documents that come
  // with it (the worker queues it delayed): those join it, while a read
  // someone asked for, or the sweep's, is never held behind it.
  'extract-notice': defineJob({
    queue: 'extract',
    payload: extractNoticePayload,
    dedupe: (p) => [
      p.noticeId,
      p.layers.join('-'),
      p.force ? 'forced' : 'normal',
      ...(p.reason === 'new_document' ? ['new-document'] : []),
    ],
  }),
  'extract-pending': defineJob({
    queue: 'extract',
    payload: extractPendingPayload,
    dedupe: sweep,
    overrides: once,
  }),
  'extract-upload': defineJob({
    queue: 'extract',
    payload: extractUploadPayload,
    dedupe: (p) => [p.documentId],
  }),
  ...UPLOAD_READING_JOBS,
  'summarise-notice': defineJob({
    queue: 'extract',
    payload: summariseNoticePayload,
    dedupe: (p) => [p.noticeId],
  }),
  'judge-similarity': defineJob({
    queue: 'extract',
    payload: judgeSimilarityPayload,
    dedupe: (p) => [p.organizationId, p.noticeId],
  }),
  // index
  'index-notice': defineJob({
    queue: 'index',
    payload: indexNoticePayload,
    dedupe: (p) => [p.noticeId],
  }),
  'index-document': defineJob({
    queue: 'index',
    payload: indexDocumentPayload,
    dedupe: (p) => [p.documentId],
  }),
  'compute-neighbours': defineJob({
    queue: 'index',
    payload: computeNeighboursPayload,
    dedupe: (p) => [p.noticeId],
  }),
  'index-pending': defineJob({
    queue: 'index',
    payload: indexPendingPayload,
    dedupe: sweep,
    overrides: once,
  }),
  // A warm-up only matters because it ran recently: a failed one is not
  // retried, the next tick (five minutes later) is the retry.
  'warm-vector-indexes': defineJob({
    queue: 'index',
    payload: warmVectorIndexesPayload,
    dedupe: sweep,
    overrides: once,
  }),
  // Operator walks: a failed batch is re-run by the operator, not retried into a paid loop.
  'reindex-scope': defineJob({
    queue: 'index',
    payload: reindexScopePayload,
    dedupe: (p) => [
      p.kind,
      p.focus ? 'focus' : 'mirror',
      p.dryRun ? 'dry-run' : 'run',
      cursor(p.afterId),
    ],
    overrides: once,
  }),
  'recompute-neighbours': defineJob({
    queue: 'index',
    payload: recomputeNeighboursPayload,
    dedupe: (p) => [
      p.everywhere ? 'mirror' : 'focus',
      p.recompute ? 'recompute' : 'missing',
      cursor(p.afterId),
    ],
    overrides: once,
  }),
  // enrich
  classify: defineJob({
    queue: 'enrich',
    payload: classifyPayload,
    dedupe: (p) =>
      p.noticeIds === undefined
        ? [p.scope, p.rulesOnly ? 'rules' : 'auto', cursor(p.afterId)]
        : [digestIds(p.noticeIds), p.rulesOnly ? 'rules' : 'auto'],
  }),
  'parse-awards': defineJob({
    queue: 'enrich',
    payload: parseAwardsPayload,
    dedupe: (p) => [
      p.reparseOlderThanVersion === undefined ? 'pending' : `v${p.reparseOlderThanVersion}`,
    ],
  }),
  'enrich-websites': defineJob({ queue: 'enrich', payload: enrichWebsitesPayload, dedupe: sweep }),
  'enrich-team-leads': defineJob({
    queue: 'enrich',
    payload: enrichTeamLeadsPayload,
    dedupe: sweep,
  }),
  'sync-projects': defineJob({ queue: 'enrich', payload: syncProjectsPayload, dedupe: sweep }),
  // notify
  'operator-new-organization': defineJob({
    queue: 'notify',
    payload: operatorNewOrganizationPayload,
    dedupe: (p) => [p.organizationId],
  }),
  'saved-search-digest': defineJob({
    queue: 'notify',
    payload: savedSearchDigestPayload,
    dedupe: (p) => [p.frequency],
  }),
  'deadline-reminder': defineJob({
    queue: 'notify',
    payload: deadlineReminderPayload,
    dedupe: sweep,
  }),
  'profile-freshness': defineJob({
    queue: 'notify',
    payload: profileFreshnessPayload,
    dedupe: sweep,
  }),
  // maintenance
  'prune-out-of-scope': defineJob({
    queue: 'maintenance',
    payload: pruneOutOfScopePayload,
    dedupe: (p) => [p.apply ? 'apply' : 'dry-run', p.keepBlobs ? 'keep-blobs' : 'delete-blobs'],
  }),
  'expire-answer-cache': defineJob({
    queue: 'maintenance',
    payload: expireAnswerCachePayload,
    dedupe: sweep,
  }),
  'recompute-scores': defineJob({
    queue: 'maintenance',
    payload: recomputeScoresPayload,
    dedupe: (p) => [p.organizationId ?? ALL],
  }),
  'screen-organizations': defineJob({
    queue: 'maintenance',
    payload: screenOrganizationsPayload,
    dedupe: (p) => [p.organizationId ?? ALL],
  }),
  'reclaim-token-reservations': defineJob({
    queue: 'maintenance',
    payload: reclaimTokenReservationsPayload,
    dedupe: sweep,
  }),
  'merge-companies': defineJob({
    queue: 'maintenance',
    payload: mergeCompaniesPayload,
    dedupe: sweep,
  }),
  // Not an aggregate job: the feed has no rates before its first day, so the
  // radar's historical rates are Pintell's to add (docs/MIRROR.md, ownership).
  'backfill-fx': defineJob({
    queue: 'maintenance',
    payload: backfillFxPayload,
    dedupe: (p) => [p.afterDate ?? 'start'],
    overrides: once,
  }),
  ...CONTACT_JOBS,
  ...MIRROR_JOBS,
  ...RADAR_JOBS,
};
