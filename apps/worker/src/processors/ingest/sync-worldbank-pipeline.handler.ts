import type { JobPayload } from '@pintell/jobs';
import { createRunStats, recordRunError, recordUpsertPlan } from '@pintell/sources';
import { readWorldBankPipeline } from '@pintell/sources/worldbank';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { CacheTags } from '../../infra/cache-tags.js';
import { Clock } from '../../infra/clock.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { focusScope } from '../shared/focus.js';
import { FollowUpDispatcher, planFollowUps } from './follow-ups.js';
import { ForecastStore } from './forecast-store.js';
import { NoticeWriter } from './notice-writer.js';
import { SyncRunStore } from './sync-run-store.js';
import { changedAnything, runRecordedSync, syncSummary } from './sync-session.js';
import { Upstreams } from './upstreams.js';

/**
 * The World Bank's project pipeline as potential opportunities, read daily.
 * Under focus-only ingestion only the focus countries are asked for. A
 * forecast the pipeline no longer lists is removed, but never after an empty
 * answer, which is likelier an upstream fault than an empty pipeline.
 */
@Injectable()
export class SyncWorldBankPipelineHandler {
  constructor(
    private readonly upstreams: Upstreams,
    private readonly writer: NoticeWriter,
    private readonly forecasts: ForecastStore,
    private readonly runs: SyncRunStore,
    private readonly followUps: FollowUpDispatcher,
    private readonly cache: CacheTags,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(
    payload: JobPayload<'sync-worldbank-pipeline'>,
    context: JobContext,
  ): Promise<JobResult> {
    const { features } = this.settings;
    const scope = focusScope(features);
    const countries = features.ingestFocusOnly ? (scope.members ?? null) : null;
    const stats = createRunStats('worldbank');
    let retired: readonly string[] = [];
    const outcome = await runRecordedSync(
      {
        runs: this.runs,
        source: 'worldbank',
        trigger: payload.trigger,
        stats,
        details: { jobId: context.jobId, scope: 'pipeline' },
        log: context.log,
      },
      async (committed) => {
        const read = await readWorldBankPipeline({
          client: this.upstreams.projects,
          countries,
          withNotices: (ids) => this.forecasts.projectsWithNotices('worldbank', ids),
          stats,
          signal: context.signal,
        });
        const result = await this.writer.write(read.notices, { listingRead: false });
        recordUpsertPlan(stats, result.plan);
        committed.push(result);
        if (stats.noticesSeen === 0) {
          recordRunError(stats, 'the pipeline answered empty; no forecast removed');
        } else {
          retired = await this.forecasts.retirePotential('worldbank', read.listedIds);
        }
      },
      async (committed) => {
        if (changedAnything(committed) || retired.length > 0) {
          await this.cache.bump('tenders');
        }
        const plan = planFollowUps(committed, { now: this.clock.now(), features });
        return this.followUps.dispatch(plan, context);
      },
    );
    return { ...syncSummary(outcome, stats), retired: retired.length, followUps: outcome.handedOn };
  }
}
