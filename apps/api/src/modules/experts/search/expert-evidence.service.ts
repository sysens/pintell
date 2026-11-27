import { Inject, Injectable } from '@nestjs/common';
import {
  type EvidenceRequestResponse,
  EXPERT_EVIDENCE_DAILY_LIMIT,
  type Locale,
} from '@pintell/contracts';
import { evidenceRequirements, evidenceRequirementsKey } from '@pintell/domain/matching';

import type { Principal } from '../../../common/auth/principal.js';
import { notFound } from '../../../common/errors/app-error.js';
import { JobsService } from '../../../infrastructure/queue/jobs.service.js';
import { organizationOf } from '../../member/active-organization.js';
import { ModelRuntime } from '../../models/model-runtime.js';
import { unchecked } from './expert-evidence-view.js';
import { ExpertEvidenceRepository } from './expert-evidence.repository.js';
import { ExpertSearchesService } from './expert-searches.service.js';

function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * `POST /v1/organization/expert-searches/:id/positions/:positionId/evidence`:
 * asks for the candidates shown under one position to be checked by a model
 * against the position's requirements. Queues the check when a candidate is
 * left unchecked and the organization's daily allowance has room; the worker
 * reads the profiles, and the search shows the evidence when it is next
 * loaded. A deployment without a model answers 503 `feature_disabled` rather
 * than queue a check nobody runs.
 */
@Injectable()
export class ExpertEvidenceService {
  constructor(
    @Inject(ExpertSearchesService)
    private readonly searches: Pick<ExpertSearchesService, 'detail'>,
    @Inject(ExpertEvidenceRepository)
    private readonly evidence: Pick<ExpertEvidenceRepository, 'markRunning' | 'checkedSince'>,
    @Inject(JobsService) private readonly jobs: Pick<JobsService, 'enqueue'>,
    @Inject(ModelRuntime) private readonly models: Pick<ModelRuntime, 'requireClaude'>,
  ) {}

  async request(
    principal: Principal,
    searchId: string,
    positionId: string,
    locale: Locale,
    now = new Date(),
  ): Promise<EvidenceRequestResponse> {
    this.models.requireClaude();
    const organizationId = organizationOf(principal);
    // The search as its organization sees it: the same positions, the same candidates.
    const detail = await this.searches.detail(principal, searchId, locale);
    const position = detail.positions.find((entry) => entry.id === positionId);
    if (position === undefined) {
      throw notFound('Expert search position not found.');
    }
    const remainingToday = Math.max(
      0,
      EXPERT_EVIDENCE_DAILY_LIMIT -
        (await this.evidence.checkedSince(organizationId, startOfUtcDay(now))),
    );
    const open = unchecked(position.matches);
    if (open.length === 0 || position.evidenceCheck.state === 'running') {
      return { status: 'nothing_to_check', candidates: 0, remainingToday };
    }
    if (remainingToday === 0) {
      return { status: 'limit_reached', candidates: open.length, remainingToday };
    }
    const expertIds = open.slice(0, remainingToday);
    const requirements = evidenceRequirements(position);
    await this.evidence.markRunning(searchId, positionId);
    await this.jobs.enqueue('extract', 'check-expert-evidence', {
      searchId,
      organizationId,
      positionId,
      title: position.title,
      requirements,
      requirementsKey: evidenceRequirementsKey(requirements),
      expertIds,
      locale,
    });
    return { status: 'queued', candidates: expertIds.length, remainingToday };
  }
}
