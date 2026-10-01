import type { JobPayload } from '@pintell/jobs';
import { createRunStats, recordUpsertPlan } from '@pintell/sources';
import {
  BACKFILL_LEASE,
  type BackfillSliceOutcome,
  choosePartition,
  isPartitionDone,
  type PartitionState,
  planMissingPartitions,
  runBackfillSlice,
  summariseBackfill,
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
import { PartitionStore } from './partition-store.js';
import { SyncRunStore } from './sync-run-store.js';
import { changedAnything, runRecordedSync } from './sync-session.js';
import { Upstreams } from './upstreams.js';

/** Another process took the lease while this slice ran (it stalled past the TTL). */
export class LeaseLostError extends Error {
  override readonly name = 'LeaseLostError';
}

/**
 * One bounded slice of the World Bank archive (L-02). Upstream refuses any
 * offset past 100 000 while the archive holds ~413 000 notices, so history is
 * walked in partitions (country, then country × method past the cap), each
 * with a checkpoint. Only one slice runs at a time — two would re-fetch the
 * same offsets from a public API for no extra data — enforced with a Redis
 * lease renewed after every page. A no-op once every partition is complete.
 */
@Injectable()
export class BackfillSliceHandler {
  constructor(
    private readonly upstreams: Upstreams,
    private readonly partitions: PartitionStore,
    private readonly leases: LeaseStore,
    private readonly writer: NoticeWriter,
    private readonly runs: SyncRunStore,
    private readonly followUps: FollowUpDispatcher,
    private readonly cache: CacheTags,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(payload: JobPayload<'backfill-slice'>, context: JobContext): Promise<JobResult> {
    if (!this.settings.features.backfill) {
      return { skipped: 'disabled' };
    }
    const token = await this.leases.acquire(BACKFILL_LEASE.key, BACKFILL_LEASE.ttlMs);
    if (token === null) {
      context.log.info('backfill lease held by another slice; skipping');
      return { skipped: 'lease_held' };
    }
    try {
      return await this.#slice(payload, context, token);
    } finally {
      await this.leases.release(BACKFILL_LEASE.key, token);
    }
  }

  /** Partitions that should exist are created first, so discovery never waits a cycle. */
  async #partitions(): Promise<PartitionState[]> {
    const { features } = this.settings;
    const existing = await this.partitions.list();
    const missing = planMissingPartitions({
      existingKeys: new Set(existing.map((partition) => partition.key)),
      knownCountries: await this.partitions.knownCountries(),
      focusOnly: features.ingestFocusOnly,
      focusCountries: focusScope(features).members ?? [],
    });
    if (missing.length === 0) {
      return existing;
    }
    await this.partitions.create(missing, null);
    return this.partitions.list();
  }

  async #slice(
    payload: JobPayload<'backfill-slice'>,
    context: JobContext,
    token: string,
  ): Promise<JobResult> {
    const { features } = this.settings;
    const config = this.upstreams.worldBankConfig;
    const partitions = await this.#partitions();
    const target =
      payload.partitionId === undefined
        ? choosePartition(partitions, features.ingestFocusOnly)
        : (partitions.find((partition) => partition.key === payload.partitionId) ?? null);
    if (target === null) {
      if (payload.partitionId !== undefined) {
        return { skipped: 'unknown_partition', partition: payload.partitionId };
      }
      const progress = summariseBackfill(partitions, config.maxOffset);
      return { idle: true, complete: progress.complete, partitions: progress.partitionsTotal };
    }
    if (isPartitionDone(target.status)) {
      return { skipped: 'partition_done', partition: target.key, status: target.status };
    }
    const leaseUntil = (): Date => new Date(this.clock.now().getTime() + BACKFILL_LEASE.ttlMs);
    await this.partitions.markRunning(target.key, leaseUntil(), this.clock.now());

    const stats = createRunStats('worldbank');
    // Set inside the recorded walk; read after it (a closure assignment the
    // compiler cannot follow through a plain local).
    const sliced: { outcome: BackfillSliceOutcome | null } = { outcome: null };
    const session = await runRecordedSync(
      {
        runs: this.runs,
        source: 'worldbank',
        trigger: 'backfill',
        stats,
        details: { partition: target.key, jobId: context.jobId },
        log: context.log,
      },
      async () => {
        const results: NoticeWriteResult[] = [];
        const slice = await runBackfillSlice({
          client: this.upstreams.worldBank,
          partition: target,
          maxPages: payload.pages ?? config.backfillPagesPerRun,
          rowsPerPage: payload.rows ?? config.rowsPerPage,
          maxOffset: config.maxOffset,
          pageDelayMs: config.backfillPageDelayMs,
          stats,
          scope: focusScope(features).gate,
          mapOptions: { noticeDetailUrlTemplate: config.noticeDetailUrlTemplate },
          onPage: async (notices) => {
            const result = await this.writer.write(notices, { listingRead: false });
            recordUpsertPlan(stats, result.plan);
            results.push(result);
          },
          renewLease: async () => {
            if (!(await this.leases.renew(BACKFILL_LEASE.key, token, BACKFILL_LEASE.ttlMs))) {
              throw new LeaseLostError(`backfill lease lost during ${target.key}`);
            }
            await this.partitions.extendLease(target.key, leaseUntil());
          },
          signal: context.signal,
        });
        sliced.outcome = slice;
        // Saved before the run is judged: a slice whose first page failed
        // still returns the partition to `pending` with its error recorded.
        await this.partitions.saveOutcome(
          slice,
          { created: stats.created, updated: stats.updated, unchanged: stats.unchanged },
          this.clock.now(),
        );
        return results;
      },
    );
    if (changedAnything(session.results)) {
      await this.cache.bump('tenders');
    }
    const followUps = await this.followUps.dispatch(
      planFollowUps(session.results, { now: this.clock.now(), features }),
      context,
    );
    const outcome = sliced.outcome;
    return {
      partition: target.key,
      status: outcome?.status ?? 'running',
      nextOffset: outcome?.nextOffset ?? target.nextOffset,
      children: outcome?.children.length ?? 0,
      created: stats.created,
      updated: stats.updated,
      unchanged: stats.unchanged,
      outOfScope: stats.outOfScope,
      followUps,
    };
  }
}
