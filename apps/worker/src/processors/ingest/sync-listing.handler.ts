import type { NoticeSource } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import {
  createRunStats,
  type NoticeBatch,
  recordRunNote,
  recordUpsertPlan,
  type SyncRunStats,
} from '@pintell/sources';
import { walkAdbNotices } from '@pintell/sources/adb';
import { walkEbrdNotices } from '@pintell/sources/ebrd';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { CacheTags } from '../../infra/cache-tags.js';
import { Clock } from '../../infra/clock.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { focusScope } from '../shared/focus.js';
import { type CapturedFileRun, CapturedFiles } from './captured-files.js';
import { FollowUpDispatcher, planFollowUps } from './follow-ups.js';
import { ListingExtras } from './listing-extras.js';
import { NoticeStore } from './notice-store.js';
import { NoticeWriter, type NoticeWriteResult } from './notice-writer.js';
import { SyncRunStore } from './sync-run-store.js';
import { changedAnything, runRecordedSync, syncSummary } from './sync-session.js';
import { Upstreams } from './upstreams.js';

/**
 * The listing sources: ADB's consulting listing (L-03) and EBRD's ECEPP
 * (L-04). Each walk looks up the stored listing state first and opens a detail
 * page only for a row that is new, moved, or older than the refresh bound; the
 * writer stores both hashes and records the read time on every notice whose
 * detail was read.
 *
 * No ingest gate here, by the sources' design: both listings hold open notices
 * only (~190 ADB rows, a few dozen EBRD), and the country is only knowable
 * from the detail page, so declining a row would re-read its page every tick.
 */
@Injectable()
export class SyncListingHandlers {
  constructor(
    private readonly upstreams: Upstreams,
    private readonly store: NoticeStore,
    private readonly writer: NoticeWriter,
    private readonly runs: SyncRunStore,
    private readonly followUps: FollowUpDispatcher,
    private readonly extras: ListingExtras,
    private readonly captured: CapturedFiles,
    private readonly cache: CacheTags,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  /**
   * `refreshProfiles` re-reads every open profile page (legacy `sync_adb
   * --refresh-profiles`) — the backfill after a change to what a CSRN read
   * collects. The files a CSRN lists are captured only while harvesting is on,
   * and ADB's projects are read from its IATI registry after the walk.
   */
  adb(payload: JobPayload<'sync-adb'>, context: JobContext): Promise<JobResult> {
    const now = this.clock.now();
    const stats = createRunStats('adb');
    const config = this.upstreams.adbConfig;
    const countries = focusScope(this.settings.features).countries;
    const files = this.settings.features.harvest ? this.captured.forRun() : null;
    return this.#run('adb', payload, stats, context, {
      files,
      walk: () =>
        walkAdbNotices({
          client: this.upstreams.adb,
          config: { ...config, maxPages: payload.pages ?? config.maxPages },
          stats,
          lookup: (ids) => this.store.listingState(ids),
          files,
          now,
          countries,
          refreshAll: payload.refreshProfiles,
          signal: context.signal,
        }),
      afterWalk: () =>
        this.extras.mirrorProjects('adb', this.upstreams.adbProjects, {
          stats,
          now,
          refreshDays: config.projectRefreshDays,
          countries,
          signal: context.signal,
        }),
    });
  }

  /** `refreshProfiles` re-reads every open notice page (legacy `sync_ebrd --refresh-profiles`). */
  ebrd(payload: JobPayload<'sync-ebrd'>, context: JobContext): Promise<JobResult> {
    const now = this.clock.now();
    const stats = createRunStats('ebrd');
    // Section files of exercises the account accessed, only with an ECEPP account.
    const exercises = this.upstreams.ebrdExercises;
    const files =
      exercises !== null && this.settings.features.harvest ? this.captured.forRun() : null;
    return this.#run('ebrd', payload, stats, context, {
      files,
      walk: () =>
        this.#withSessionNotes(
          walkEbrdNotices({
            client: this.upstreams.ebrd,
            config: this.upstreams.ebrdConfig,
            stats,
            lookup: (ids) => this.store.listingState(ids),
            now,
            countries: focusScope(this.settings.features).countries,
            refreshAll: payload.refreshProfiles,
            exercises,
            files,
            signal: context.signal,
          }),
          stats,
          context,
        ),
    });
  }

  /**
   * The walk, then what the portal session went through during it (a renewed or
   * discarded sign-in, with what ECEPP answered) as notes on this run and warnings
   * in the log, whether the walk finished or failed.
   */
  async *#withSessionNotes(
    walk: AsyncGenerator<NoticeBatch>,
    stats: SyncRunStats,
    context: JobContext,
  ): AsyncGenerator<NoticeBatch> {
    this.upstreams.ebrdSessionNotes.take();
    try {
      yield* walk;
    } finally {
      for (const note of this.upstreams.ebrdSessionNotes.take()) {
        recordRunNote(stats, note);
        context.log.warn({ note }, 'ECEPP session');
      }
    }
  }

  async #run(
    source: NoticeSource,
    payload: { readonly trigger: string; readonly refreshProfiles: boolean },
    stats: SyncRunStats,
    context: JobContext,
    steps: {
      readonly walk: () => AsyncGenerator<NoticeBatch>;
      /** Where the walk's captured files went this run; null when it captures none. */
      readonly files: CapturedFileRun | null;
      readonly afterWalk?: () => Promise<void>;
    },
  ): Promise<JobResult> {
    const outcome = await runRecordedSync(
      {
        runs: this.runs,
        source,
        trigger: payload.trigger,
        stats,
        details: { jobId: context.jobId, refreshProfiles: payload.refreshProfiles },
        log: context.log,
      },
      async () => {
        const results: NoticeWriteResult[] = [];
        for await (const batch of steps.walk()) {
          const result = await this.writer.write(batch.notices, {
            listingRead: true,
            corrections: batch.countryCorrections,
            sectorCorrections: batch.sectorCorrections,
          });
          recordUpsertPlan(stats, result.plan);
          results.push(result);
          await this.extras.afterBatch(batch, this.clock.now());
        }
        await steps.afterWalk?.();
        return results;
      },
    );
    if (
      changedAnything(outcome.results) ||
      stats.countriesCorrected > 0 ||
      stats.projectsMirrored > 0
    ) {
      await this.cache.bump('tenders');
    }
    const plan = planFollowUps(outcome.results, {
      now: this.clock.now(),
      features: this.settings.features,
    });
    const followUps = await this.followUps.dispatch(plan, context);
    const captureFollowUps =
      steps.files === null
        ? []
        : await this.extras.captureFollowUps(steps.files.saved, context, {
            now: this.clock.now(),
            extracting: new Set(plan.extractNoticeIds),
          });
    return {
      ...syncSummary(outcome, stats),
      detailsFetched: stats.detailsFetched,
      detailsRefreshed: stats.detailsRefreshed,
      filesCaptured: stats.filesCaptured,
      projectsMirrored: stats.projectsMirrored,
      followUps,
      captureFollowUps,
    };
  }
}
