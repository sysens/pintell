import type { JsonObject } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import { createRunStats, recordUpsertPlan } from '@pintell/sources';
import {
  COUNTRY_FILTER,
  METHOD_FILTER,
  planWorldBankSyncRequests,
  walkWorldBankSync,
  type WorldBankFilters,
} from '@pintell/sources/worldbank';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { CacheTags } from '../../infra/cache-tags.js';
import { Clock } from '../../infra/clock.js';
import { LeaseStore } from '../../infra/lease.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { focusScope } from '../shared/focus.js';
import { FollowUpDispatcher, planFollowUps } from './follow-ups.js';
import { NoticeWriter, type NoticeWriteResult } from './notice-writer.js';
import { SyncRunStore } from './sync-run-store.js';
import { changedAnything, exclusiveSync, runRecordedSync, syncSummary } from './sync-session.js';
import { Upstreams } from './upstreams.js';

/** An operator's filters, exactly as given; undefined for a periodic run. */
export function explicitFilters(
  payload: Pick<JobPayload<'sync-worldbank'>, 'country' | 'methodCode'>,
): WorldBankFilters | undefined {
  if (payload.country === undefined && payload.methodCode === undefined) {
    return undefined;
  }
  return {
    ...(payload.country === undefined ? {} : { [COUNTRY_FILTER]: payload.country }),
    ...(payload.methodCode === undefined ? {} : { [METHOD_FILTER]: payload.methodCode }),
  };
}

/**
 * World Bank notices (L-01). Under focus-only ingestion the run asks each
 * focus country for its own newest pages: the global feed's newest ~2 500
 * rows are 96% out of scope, and on a busy day a focus notice falls past that
 * window between two runs and is never seen. Each page is written in its own
 * transaction before the next is fetched.
 */
@Injectable()
export class SyncWorldBankHandler {
  constructor(
    private readonly upstreams: Upstreams,
    private readonly writer: NoticeWriter,
    private readonly runs: SyncRunStore,
    private readonly followUps: FollowUpDispatcher,
    private readonly cache: CacheTags,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    private readonly leases: LeaseStore,
  ) {}

  async handle(payload: JobPayload<'sync-worldbank'>, context: JobContext): Promise<JobResult> {
    const { features } = this.settings;
    const config = this.upstreams.worldBankConfig;
    const scope = focusScope(features);
    if (scope.gate.widened) {
      context.log.warn(
        { group: scope.group },
        'focus-only ingestion is on but the country group is unknown; ingesting every country',
      );
    }
    const requests = planWorldBankSyncRequests({
      focusOnly: features.ingestFocusOnly,
      focusCountries: scope.members ?? [],
      explicitFilters: explicitFilters(payload),
      maxPages: payload.pages ?? config.maxPages,
      focusPagesPerCountry: payload.pages ?? config.focusPagesPerCountry,
    });
    const stats = createRunStats('worldbank');
    return exclusiveSync(this.leases, 'worldbank', context.log, async () => {
      const outcome = await runRecordedSync(
        {
          runs: this.runs,
          source: 'worldbank',
          trigger: payload.trigger,
          stats,
          details: { requests: requests.map((request) => request.label), jobId: context.jobId },
          log: context.log,
        },
        async (committed) => {
          const batches = walkWorldBankSync({
            client: this.upstreams.worldBank,
            requests,
            rowsPerPage: payload.rows ?? config.rowsPerPage,
            stats,
            scope: scope.gate,
            mapOptions: { noticeDetailUrlTemplate: config.noticeDetailUrlTemplate },
            signal: context.signal,
          });
          for await (const batch of batches) {
            const result = await this.writer.write(batch.notices, { listingRead: false });
            recordUpsertPlan(stats, result.plan);
            committed.push(result);
          }
        },
        (committed) => this.#handOn(committed, context),
      );
      return { ...syncSummary(outcome, stats), followUps: outcome.handedOn };
    });
  }

  async #handOn(results: readonly NoticeWriteResult[], context: JobContext): Promise<JsonObject> {
    if (changedAnything(results)) {
      await this.cache.bump('tenders');
    }
    const features = this.settings.features;
    return this.followUps.dispatch(
      planFollowUps(results, { now: this.clock.now(), features }),
      context,
    );
  }
}
