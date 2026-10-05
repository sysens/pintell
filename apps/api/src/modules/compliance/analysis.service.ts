import { Inject, Injectable } from '@nestjs/common';
import type { AnalysisRequestResponse, TenderAnalysis } from '@pintell/contracts';
import {
  analysisState,
  hasModelRead,
  LAYER_ORDER,
  pendingDecision,
} from '@pintell/domain/compliance';

import { AppError, notFound } from '../../common/errors/app-error.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../console/shared/console-settings.js';
import {
  type AnalysisNotice,
  type AnalysisReadInputs,
  AnalysisRepository,
} from './analysis.repository.js';

export type AnalysisStore = Pick<
  AnalysisRepository,
  'notice' | 'readInputs' | 'requested' | 'usedToday' | 'record'
>;
export type AnalysisJobs = Pick<JobsService, 'enqueue'>;
type AnalysisSettings = Pick<ConsoleSettings, 'modelAvailable' | 'analysisDailyLimit'>;

const DAY_MS = 86_400_000;

function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function latestRunAt(inputs: AnalysisReadInputs): string | null {
  const times = inputs.runs.map((run) => run.createdAt.getTime());
  return times.length === 0 ? null : new Date(Math.max(...times)).toISOString();
}

/**
 * A tender's compliance analysis, on request. The model reads a tender only
 * when an organization asks — the first request pays for the read, every later
 * one reuses it — and the free rule layer reads every tender as it arrives.
 */
@Injectable()
export class AnalysisService {
  constructor(
    @Inject(AnalysisRepository) private readonly store: AnalysisStore,
    @Inject(JobsService) private readonly jobs: AnalysisJobs,
    @InjectConsoleSettings() private readonly settings: AnalysisSettings,
  ) {}

  async view(organizationId: string, noticeId: string, now = new Date()): Promise<TenderAnalysis> {
    const notice = await this.#notice(noticeId, now);
    const [inputs, requested, used] = await Promise.all([
      this.store.readInputs(noticeId),
      this.store.requested(organizationId, noticeId),
      this.store.usedToday(organizationId, startOfUtcDay(now)),
    ]);
    return this.#shape(notice, inputs, now, { requested, used });
  }

  /**
   * Starts the read when the tender has none current, or joins the one under
   * way. Only a first model read of the tender takes one of the day's
   * allowance; a tender already read is answered at once, free.
   */
  async request(
    organizationId: string,
    userId: string,
    noticeId: string,
    now = new Date(),
  ): Promise<AnalysisRequestResponse> {
    const notice = await this.#notice(noticeId, now);
    if (!this.settings.modelAvailable) {
      throw new AppError('feature_disabled', 409, 'Tender analysis is not available right now.');
    }
    if (!notice.open) {
      throw new AppError('conflict', 409, 'This tender has closed; it is no longer analysed.');
    }
    const inputs = await this.store.readInputs(noticeId);
    const state = analysisState({ ...inputs, now });
    const decision = pendingDecision({
      requested: LAYER_ORDER,
      runs: inputs.runs,
      latestDocumentAt: inputs.latestDocumentAt,
    });
    const start = decision === 'read' && state !== 'queued' && state !== 'running';
    const dayStart = startOfUtcDay(now);
    const outcome = await this.store.record({
      organizationId,
      noticeId,
      userId,
      now,
      charge: start && !hasModelRead(inputs.runs),
      dayStart,
      limit: this.settings.analysisDailyLimit,
    });
    if (outcome.status === 'over_quota') {
      const retryAfterSeconds = Math.ceil((dayStart.getTime() + DAY_MS - now.getTime()) / 1000);
      throw new AppError(
        'quota_exhausted',
        429,
        `Today's ${String(this.settings.analysisDailyLimit)} new tender analyses are used up.`,
        { retryAfterSeconds },
      );
    }
    if (start) {
      await this.jobs.enqueue('extract', 'extract-notice', {
        noticeId,
        layers: [...LAYER_ORDER],
        reason: 'requested',
      });
    }
    const shaped = this.#shape(notice, inputs, now, { requested: true, used: outcome.used });
    return { ...shaped, state: start ? 'queued' : shaped.state, charged: outcome.charged };
  }

  async #notice(noticeId: string, now: Date): Promise<AnalysisNotice> {
    const notice = await this.store.notice(noticeId, now);
    if (notice === null) {
      throw notFound();
    }
    return notice;
  }

  #shape(
    notice: AnalysisNotice,
    inputs: AnalysisReadInputs,
    now: Date,
    organization: { readonly requested: boolean; readonly used: number },
  ): TenderAnalysis {
    return {
      noticeId: notice.id,
      state: analysisState({ ...inputs, now }),
      lastRunAt: latestRunAt(inputs),
      requested: organization.requested,
      available: this.settings.modelAvailable && notice.open,
      quota: { used: organization.used, limit: this.settings.analysisDailyLimit },
    };
  }
}
