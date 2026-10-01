import type { ClaudeClient } from '@pintell/ai';
import type { JsonObject } from '@pintell/contracts';
import { defaultLayers } from '@pintell/domain/compliance';
import { type NoticeFollowUps, planNoticeFollowUps } from '@pintell/domain/tenders';
import { dispatchNoticeFollowUps } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { FeatureFlags } from '../../config/env.js';
import { ErrorReporter } from '../../infra/error-reporter.js';
import { JobProducer } from '../../infra/job-producer.js';
import { CLAUDE_CLIENT } from '../../infra/tokens.js';
import type { JobContext } from '../../runtime/handler.js';
import type { NoticeWriteResult } from './notice-writer.js';

/** Work a sync hands on, decided from what it wrote. */
export type FollowUps = NoticeFollowUps;

export interface FollowUpContext {
  readonly now: Date;
  readonly features: FeatureFlags;
}

/**
 * Pure: the follow-ups for a set of writes (`planNoticeFollowUps`, shared
 * with the console's hand-entered notices). A sync classifies with the rules
 * as it writes, so it plans no classification of its own.
 */
export function planFollowUps(
  results: readonly NoticeWriteResult[],
  context: FollowUpContext,
): FollowUps {
  return planNoticeFollowUps(
    {
      created: results.flatMap((result) => result.created),
      updated: results.flatMap((result) => result.updated),
    },
    { now: context.now, flags: context.features },
  );
}

/**
 * Queues a plan. A failed enqueue is logged and reported but does not fail the
 * sync: the notices are already written, a retry would re-walk the upstream
 * for nothing, and the sweeps pick up what was not queued.
 */
@Injectable()
export class FollowUpDispatcher {
  constructor(
    private readonly jobs: JobProducer,
    private readonly reporter: ErrorReporter,
    @Inject(CLAUDE_CLIENT) private readonly claude: ClaudeClient | null,
  ) {}

  async dispatch(plan: FollowUps, context: JobContext): Promise<JsonObject> {
    const outcome = await dispatchNoticeFollowUps(plan, this.jobs, {
      layers: defaultLayers(this.claude !== null),
      requestId: context.requestId,
      onFailure: (followUp, error) => {
        context.log.error({ err: error, followUp }, 'follow-up could not be queued');
        this.reporter.captureError(error, { followUp, queue: context.queue });
      },
    });
    return {
      queued: [...outcome.queued],
      failed: [...outcome.failed],
      indexed: plan.indexNoticeIds.length,
      extracted: plan.extractNoticeIds.length,
    };
  }
}
