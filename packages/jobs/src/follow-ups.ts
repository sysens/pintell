import { ensureError, type ExtractionLayer } from '@pintell/contracts';

import type { EnqueuedJob, EnqueueOptions } from './producer.js';
import type { QueueName } from './queues.js';
import type { JobInput, JobNameOf } from './types.js';

/** Anything that queues typed jobs: the worker's `JobProducer`, the API's `JobsService`. */
export interface JobSink {
  enqueue<Queue extends QueueName, Name extends JobNameOf<Queue>>(
    queue: Queue,
    name: Name,
    input: JobInput<Name>,
    options?: EnqueueOptions,
  ): Promise<EnqueuedJob>;
  enqueueMany<Queue extends QueueName, Name extends JobNameOf<Queue>>(
    queue: Queue,
    name: Name,
    inputs: readonly JobInput<Name>[],
    options?: EnqueueOptions,
  ): Promise<EnqueuedJob[]>;
}

/** The work planned after notices are written (`planNoticeFollowUps` in the domain). */
export interface NoticeFollowUpPlan {
  readonly parseAwards: boolean;
  readonly discoverLinks: boolean;
  readonly instantDigest: boolean;
  readonly indexNoticeIds: readonly string[];
  readonly extractNoticeIds: readonly string[];
  readonly classifyNoticeIds: readonly string[];
}

export interface FollowUpOutcome {
  readonly queued: readonly string[];
  readonly failed: readonly string[];
}

/** Largest `classify` batch the payload takes. */
const CLASSIFY_BATCH = 500;

function batches<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    out.push(items.slice(start, start + size));
  }
  return out;
}

/**
 * Queues a follow-up plan, step by step, the same way for a bank sync and an
 * operator's notice. A step that cannot be queued is reported through
 * `onFailure` and skipped: the notices are already written, and the periodic
 * sweeps pick up what was not queued, so one Redis hiccup must not fail (or
 * repeat) the write that planned it.
 */
export async function dispatchNoticeFollowUps(
  plan: NoticeFollowUpPlan,
  sink: JobSink,
  context: {
    readonly layers: readonly ExtractionLayer[];
    readonly requestId?: string;
    readonly onFailure: (step: string, error: Error) => void;
  },
): Promise<FollowUpOutcome> {
  const options = context.requestId === undefined ? {} : { requestId: context.requestId };
  const steps: [string, boolean, () => Promise<object>][] = [
    ['parse-awards', plan.parseAwards, () => sink.enqueue('enrich', 'parse-awards', {}, options)],
    [
      'discover-links',
      plan.discoverLinks,
      () => sink.enqueue('harvest', 'discover-links', {}, options),
    ],
    [
      'saved-search-digest',
      plan.instantDigest,
      () => sink.enqueue('notify', 'saved-search-digest', { frequency: 'instant' }, options),
    ],
    [
      'index-notice',
      plan.indexNoticeIds.length > 0,
      () =>
        sink.enqueueMany(
          'index',
          'index-notice',
          plan.indexNoticeIds.map((noticeId) => ({ noticeId })),
          options,
        ),
    ],
    [
      'extract-notice',
      plan.extractNoticeIds.length > 0,
      () =>
        sink.enqueueMany(
          'extract',
          'extract-notice',
          plan.extractNoticeIds.map((noticeId) => ({
            noticeId,
            layers: [...context.layers],
            reason: 'new_notice' as const,
          })),
          options,
        ),
    ],
    [
      'classify',
      plan.classifyNoticeIds.length > 0,
      () =>
        sink.enqueueMany(
          'enrich',
          'classify',
          batches(plan.classifyNoticeIds, CLASSIFY_BATCH).map((noticeIds) => ({ noticeIds })),
          options,
        ),
    ],
  ];
  const queued: string[] = [];
  const failed: string[] = [];
  for (const [name, wanted, run] of steps) {
    if (!wanted) {
      continue;
    }
    try {
      await run();
      queued.push(name);
    } catch (caught) {
      failed.push(name);
      context.onFailure(name, ensureError(caught));
    }
  }
  return { queued, failed };
}
