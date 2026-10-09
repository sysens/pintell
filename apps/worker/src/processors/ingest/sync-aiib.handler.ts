import type { JobPayload } from '@pintell/jobs';
import {
  createRunStats,
  recordUpsertPlan,
  type SyncRunStats,
  walkAiibNotices,
} from '@pintell/sources';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { CacheTags } from '../../infra/cache-tags.js';
import { Clock } from '../../infra/clock.js';
import { LeaseStore } from '../../infra/lease.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { focusScope } from '../shared/focus.js';
import { FollowUpDispatcher, planFollowUps } from './follow-ups.js';
import { AiibFeedStateStore } from './aiib-feed-state.js';
import { NoticeWriter, type NoticeWriteResult } from './notice-writer.js';
import { SyncRunStore } from './sync-run-store.js';
import { changedAnything, exclusiveSync, runRecordedSync, syncSummary } from './sync-session.js';
import { Upstreams } from './upstreams.js';

/** Synchronises AIIB's static procurement register with ETag revalidation and safe batch writes. */
@Injectable()
export class SyncAiibHandler {
  constructor(
    private readonly upstreams: Upstreams,
    private readonly state: AiibFeedStateStore,
    private readonly writer: NoticeWriter,
    private readonly runs: SyncRunStore,
    private readonly followUps: FollowUpDispatcher,
    private readonly cache: CacheTags,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    private readonly leases: LeaseStore,
  ) {}

  async handle(payload: JobPayload<'sync-aiib'>, context: JobContext): Promise<JobResult> {
    const stats = createRunStats('aiib');
    return exclusiveSync(this.leases, 'aiib', context.log, async () => {
      const outcome = await runRecordedSync(
        {
          runs: this.runs,
          source: 'aiib',
          trigger: payload.trigger,
          stats,
          details: { jobId: context.jobId, revalidated: true },
          log: context.log,
        },
        (committed) => this.sync(stats, context, committed),
        (committed) => this.handOn(committed, context),
      );
      return { ...syncSummary(outcome, stats), revalidated: true, followUps: outcome.handedOn };
    });
  }

  private async handOn(
    results: readonly NoticeWriteResult[],
    context: JobContext,
  ): Promise<JobResult> {
    if (changedAnything(results)) await this.cache.bump('tenders');
    const plan = planFollowUps(results, {
      now: this.clock.now(),
      features: this.settings.features,
    });
    return this.followUps.dispatch(plan, context);
  }

  private async sync(
    stats: SyncRunStats,
    context: JobContext,
    results: NoticeWriteResult[],
  ): Promise<void> {
    const state = await this.state.read();
    stats.pagesRequested += 1;
    const iterator = walkAiibNotices({
      client: this.upstreams.aiib,
      config: this.upstreams.aiibConfig,
      state,
      countries: focusScope(this.settings.features).countries,
      signal: context.signal,
    });
    for (;;) {
      const step = await iterator.next();
      if (step.done) {
        if (!step.value.modified) {
          stats.pagesFetched += 1;
          stats.unchanged += step.value.rows;
          return;
        }
        stats.pagesFetched += 1;
        await this.state.write({
          etag: step.value.etag,
          lastModified: step.value.lastModified,
          rows: step.value.rows,
        });
        return;
      }
      stats.noticesSeen += step.value.notices.length;
      const result = await this.writer.write(step.value.notices, { listingRead: true });
      recordUpsertPlan(stats, result.plan);
      results.push(result);
    }
  }
}
