import { Inject, Injectable } from '@nestjs/common';
import { SIMILARITY_DAILY_LIMIT, type SimilarityRequestResponse } from '@pintell/contracts';
import { m3Rules, similarityCandidates } from '@pintell/domain/compliance';

import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { ModelRuntime } from '../models/model-runtime.js';
import { ComplianceContextService } from './compliance-context.service.js';
import { SimilarityRepository } from './similarity.repository.js';

function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * `POST /v1/tenders/:id/similarity` (M3 §4.3). Counts the criteria open only
 * on similarity that still have an unjudged project, and queues the check
 * when there is one and the organization's daily allowance has room. The
 * worker judges; the next assessment reads the answers. A deployment without
 * a model answers 503 `feature_disabled` rather than queue a check nobody runs.
 */
@Injectable()
export class SimilarityService {
  constructor(
    private readonly contexts: ComplianceContextService,
    @Inject(SimilarityRepository)
    private readonly judgements: Pick<SimilarityRepository, 'judged' | 'criteriaJudgedSince'>,
    @Inject(JobsService) private readonly jobs: Pick<JobsService, 'enqueue'>,
    @Inject(ModelRuntime) private readonly models: Pick<ModelRuntime, 'requireClaude'>,
  ) {}

  async request(
    organizationId: string,
    noticeId: string,
    now = new Date(),
  ): Promise<SimilarityRequestResponse> {
    this.models.requireClaude();
    const context = await this.contexts.load(noticeId, organizationId);
    const rows = context.visible.rows;
    const judged = await this.judgements.judged(
      organizationId,
      rows.map((row) => row.criterionId),
    );
    const rules = {
      fx: context.fx,
      ...m3Rules(context.notice.publishedOn, now, context.notice.source),
    };
    const open = new Set(
      rows
        .filter((row) =>
          similarityCandidates(row.expression, context.vendor.capability, rules).some(
            (candidate) => !judged.has(`${row.criterionId}|${candidate.fingerprint}`),
          ),
        )
        .map((row) => row.criterionId),
    );
    const remainingToday = Math.max(
      0,
      SIMILARITY_DAILY_LIMIT -
        (await this.judgements.criteriaJudgedSince(organizationId, startOfUtcDay(now))),
    );
    if (open.size === 0) {
      return { status: 'nothing_to_judge', criteria: 0, remainingToday };
    }
    if (remainingToday === 0) {
      return { status: 'limit_reached', criteria: open.size, remainingToday };
    }
    await this.jobs.enqueue('extract', 'judge-similarity', { organizationId, noticeId });
    return { status: 'queued', criteria: open.size, remainingToday };
  }
}
