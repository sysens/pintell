import { Inject, Injectable } from '@nestjs/common';
import {
  EXPERT_LOOKUP_DAILY_LIMIT,
  EXPERT_LOOKUP_FRESH_DAYS,
  type ExpertLookup,
  type ExpertLookupRequestResponse,
  type ExpertLookupResponse,
  type Locale,
} from '@pintell/contracts';

import type { Principal } from '../../../common/auth/principal.js';
import { AppError, notFound } from '../../../common/errors/app-error.js';
import type { ApiConfig } from '../../../config/api-config.js';
import { InjectConfig } from '../../../config/config.module.js';
import { JobsService } from '../../../infrastructure/queue/jobs.service.js';
import { organizationOf } from '../../member/active-organization.js';
import { ExpertLookupRepository } from './expert-lookup.repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Whether what was found is recent enough to stand: an older lookup may be asked again. */
function isFresh(lookup: ExpertLookup | null, now: Date): boolean {
  return (
    lookup !== null &&
    now.getTime() - new Date(lookup.checkedAt).getTime() < EXPERT_LOOKUP_FRESH_DAYS * DAY_MS
  );
}

/**
 * `GET` and `POST /v1/experts/:id/lookup`: what a lookup found about an
 * expert's present work and contacts, and the request for a new one. A lookup
 * is queued when the profile has a LinkedIn address, nothing recent is known,
 * none is under way and the organization's daily allowance has room; the
 * worker asks the people-data gateway, and the page shows what it found when
 * it is next loaded. One lookup serves every organization: whoever asks
 * second sees what the first one found.
 *
 * A deployment without a gateway answers `available: false` to the read, so
 * the page offers nothing, and 503 `feature_disabled` to a request.
 */
@Injectable()
export class ExpertLookupService {
  constructor(
    @Inject(ExpertLookupRepository)
    private readonly lookups: Pick<
      ExpertLookupRepository,
      'find' | 'run' | 'markRunning' | 'lookedUpSince'
    >,
    @Inject(JobsService) private readonly jobs: Pick<JobsService, 'enqueue'>,
    @InjectConfig() private readonly config: Pick<ApiConfig, 'expertLookupEnabled'>,
  ) {}

  async get(
    principal: Principal,
    expertId: string,
    now = new Date(),
  ): Promise<ExpertLookupResponse> {
    const organizationId = organizationOf(principal);
    const [subject, run, used] = await Promise.all([
      this.lookups.find(expertId),
      this.lookups.run(expertId),
      this.lookups.lookedUpSince(organizationId, startOfUtcDay(now)),
    ]);
    if (subject === null) {
      throw notFound('Expert not found.');
    }
    const available = this.config.expertLookupEnabled;
    return {
      available,
      lookup: subject.lookup,
      state: run.state,
      failureCode: run.failureCode,
      canRequest:
        available &&
        subject.hasProfileAddress &&
        run.state !== 'running' &&
        !isFresh(subject.lookup, now),
      remainingToday: Math.max(0, EXPERT_LOOKUP_DAILY_LIMIT - used),
    };
  }

  async request(
    principal: Principal,
    expertId: string,
    locale: Locale,
    now = new Date(),
  ): Promise<ExpertLookupRequestResponse> {
    if (!this.config.expertLookupEnabled) {
      throw new AppError('feature_disabled', 503, 'Lookups are not available on this deployment.');
    }
    const organizationId = organizationOf(principal);
    const [subject, run, used] = await Promise.all([
      this.lookups.find(expertId),
      this.lookups.run(expertId),
      this.lookups.lookedUpSince(organizationId, startOfUtcDay(now)),
    ]);
    if (subject === null) {
      throw notFound('Expert not found.');
    }
    const remainingToday = Math.max(0, EXPERT_LOOKUP_DAILY_LIMIT - used);
    if (!subject.hasProfileAddress) {
      return { status: 'no_profile', remainingToday };
    }
    // Nothing is paid twice: a recent lookup stands, and one under way is joined.
    if (run.state === 'running' || isFresh(subject.lookup, now)) {
      return { status: 'up_to_date', remainingToday };
    }
    if (remainingToday === 0) {
      return { status: 'limit_reached', remainingToday };
    }
    await this.lookups.markRunning(expertId);
    await this.jobs.enqueue('extract', 'lookup-expert', {
      expertId,
      organizationId,
      userId: principal.userId,
      locale,
    });
    return { status: 'queued', remainingToday };
  }
}
