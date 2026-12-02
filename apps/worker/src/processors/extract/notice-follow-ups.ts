import type { JobProducer } from '../../infra/job-producer.js';
import type { JobContext } from '../../runtime/handler.js';
import type { ExtractionNotice, ExtractionStore } from './extraction-store.js';
import type { FollowUpStep } from './follow-ups.js';
import type { RunWrite } from './run-write.js';

/** What a notice pass's follow-ups read and queue with. */
export interface PassFollowUpContext {
  readonly store: Pick<ExtractionStore, 'scoredOrganizations' | 'isIndexed' | 'summaryState'>;
  readonly jobs: JobProducer;
  /** `INDEXING_ENABLED`: an unindexed notice is queued for indexing. */
  readonly indexing: boolean;
  /** A model is configured, so a summary can be written. */
  readonly summaries: boolean;
}

/**
 * What a public notice pass hands on, for `FollowUpQueue.dispatch`: scores
 * that read this notice's requirements are stale now; an unindexed notice is
 * queued for indexing; a notice with rows but no summary gets one. Paid
 * follow-ups stay behind their own switches.
 */
export async function passFollowUps(
  { store, jobs, indexing, summaries }: PassFollowUpContext,
  pass: {
    readonly notice: ExtractionNotice;
    readonly write: RunWrite;
    /** The model layers may run for this notice (`ExtractNoticeHandler`'s rule). */
    readonly paid: boolean;
  },
  context: JobContext,
): Promise<FollowUpStep[]> {
  const { notice, write, paid } = pass;
  const options = { requestId: context.requestId };
  const steps: FollowUpStep[] = [];
  if (write.run.status !== 'failed') {
    const organizations = await store.scoredOrganizations(notice.id);
    if (organizations.length > 0) {
      steps.push({
        name: 'recompute-scores',
        run: () =>
          jobs.enqueueMany(
            'maintenance',
            'recompute-scores',
            organizations.map((organizationId) => ({ organizationId })),
            options,
          ),
      });
    }
  }
  if (indexing && !(await store.isIndexed(notice.id))) {
    steps.push({
      name: 'index-notice',
      run: () => jobs.enqueue('index', 'index-notice', { noticeId: notice.id }, options),
    });
  }
  const wantsSummary =
    paid &&
    summaries &&
    write.summary === null &&
    write.rows.requirements.some((row) => row.grounding === 'verified');
  if (wantsSummary && !(await store.summaryState(notice.id)).hasSummary) {
    steps.push({
      name: 'summarise-notice',
      run: () => jobs.enqueue('extract', 'summarise-notice', { noticeId: notice.id }, options),
    });
  }
  return steps;
}
