import { IfiApiError, IfiIntegrityError, IfiNetworkError } from '@ifi/sdk';
import { ensureError } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import { type IfiClient, redactUpstream, UPSTREAM, upstreamTerms } from '@pintell/server-kit';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { LeaseStore, withLease } from '../../infra/lease.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { MirrorFollowUps } from './follow-ups.js';
import { IFI_CLIENT } from './ifi-client.js';
import { pull, type PullReport } from './pull.js';
import { MirrorStore } from './store.js';

/**
 * One puller at a time across every replica: the lease outlives a stuck
 * process by at most its TTL and is renewed while a long pull reads on.
 */
export const PULL_LEASE = { key: 'mirror-pull', ttlMs: 2 * 60_000 } as const;

/** Any absolute URL: none is something an operator acts on. */
const ANY_URL = /\b[a-z][\w+.-]*:\/\/[^\s"'<>]+/gi;

/** `text` without the upstream's address (`baseUrl`, IFI_BASE_URL) or any URL. */
export function hideUpstream(text: string, baseUrl: string | undefined): string {
  return redactUpstream(text, upstreamTerms(baseUrl)).replace(ANY_URL, UPSTREAM);
}

/** What an operator can act on, never an upstream body or address. */
export function describeFailure(error: Error, baseUrl?: string): string {
  if (error instanceof IfiIntegrityError) {
    return `integrity check failed (${error.code}): check the client keys and the host clock`;
  }
  if (error instanceof IfiApiError) {
    // `type` is `<upstream origin>/problems/<kind>` (or an OAuth code): the kind is enough.
    const kind = error.type.split('/').findLast((part) => part !== '') ?? '';
    return hideUpstream(`upstream answered ${String(error.status)} ${kind}`, baseUrl);
  }
  if (error instanceof IfiNetworkError) {
    return `upstream unreachable after ${String(error.attempts)} attempts`;
  }
  return hideUpstream(`${error.name}: ${error.message}`, baseUrl).slice(0, 500);
}

/**
 * What a mirror job throws to BullMQ, whose failed reason the console shows:
 * an SDK failure, or any error whose message names a URL or the upstream,
 * becomes a plain Error worded by `describeFailure`, the original kept as its
 * `cause` for the logs; anything else is returned as is. Retries do not change:
 * BullMQ retries every error but an UnrecoverableError, and neither is one.
 */
export function withoutUpstream(error: Error, baseUrl: string | undefined): Error {
  const fromSdk =
    error instanceof IfiApiError ||
    error instanceof IfiIntegrityError ||
    error instanceof IfiNetworkError;
  if (!fromSdk && hideUpstream(error.message, baseUrl) === error.message) {
    return error;
  }
  return new Error(describeFailure(error, baseUrl), { cause: error });
}

/**
 * `mirror-pull` (docs/MIRROR.md): positions the cursor, reads the change feed
 * until it is caught up or the run budget is spent, applies (write) or
 * compares (shadow) each page, and records the run for the console. A pull
 * stopped by its budget queues its own continuation, so a long catch-up runs
 * as a chain of bounded jobs rather than one that blocks a deploy's drain.
 */
@Injectable()
export class MirrorPullHandler {
  constructor(
    @Inject(IFI_CLIENT) private readonly client: IfiClient | null,
    private readonly store: MirrorStore,
    private readonly followUps: MirrorFollowUps,
    private readonly leases: LeaseStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(payload: JobPayload<'mirror-pull'>, context: JobContext): Promise<JobResult> {
    const { mode } = this.settings.mirror;
    const client = this.client;
    if (mode === 'off' || client === null) {
      return { skipped: 'mirror_off' };
    }
    const outcome = await withLease(this.leases, PULL_LEASE, context.log, () =>
      this.#pull(client, mode, payload, context),
    );
    if (!outcome.held) {
      return { skipped: 'pull_in_progress' };
    }
    // Queued once the lease is free, so another replica can take the continuation at once.
    const continued = outcome.value.status === 'partial' ? await this.#continue(context) : false;
    return { ...outcome.value, continued };
  }

  async #pull(
    client: IfiClient,
    mode: 'shadow' | 'write',
    payload: JobPayload<'mirror-pull'>,
    context: JobContext,
  ): Promise<JobResult> {
    const { mirror } = this.settings;
    const started = this.clock.now();
    const eager = { remaining: mirror.eagerBytesLimit };
    let report: PullReport;
    try {
      report = await pull(
        {
          client,
          store: this.store,
          now: () => this.clock.now(),
          limits: {
            mode,
            batchLimit: mirror.batchLimit,
            seedPageLimit: mirror.seedPageLimit,
            deadline: started.getTime() + mirror.runBudgetMs,
            seedSince: mirror.seedSince,
          },
          afterWrite: async (outcome) => {
            await this.followUps.dispatch(outcome, context, eager);
          },
          log: context.log,
          signal: context.signal,
        },
        {
          reseed: payload.reseed,
          since: payload.since === undefined ? null : new Date(payload.since),
        },
      );
    } catch (caught) {
      const error = ensureError(caught);
      const baseUrl = this.settings.mirror.connection?.baseUrl;
      await this.#record(started, 'failed', null, describeFailure(error, baseUrl), context);
      throw error;
    }
    await this.#record(started, report.status, report, null, context);
    context.log.info({ mode, trigger: payload.trigger, ...report }, 'mirror pull finished');
    return {
      mode,
      status: report.status,
      appliedSeq: report.appliedSeq,
      seeding: report.seeding,
      gone: report.gone,
      pages: report.pages,
      events: report.events,
      applied: report.applied,
      compared: report.compared,
      discrepancies: report.discrepancies,
      kept: report.kept,
      conflicts: report.conflicts,
    };
  }

  /** The record is for the console; failing to write it must not hide the run's own outcome. */
  async #record(
    started: Date,
    status: 'caught_up' | 'partial' | 'failed',
    report: PullReport | null,
    error: string | null,
    context: JobContext,
  ): Promise<void> {
    const finished = this.clock.now();
    try {
      await this.store.recordRun({
        at: finished,
        status,
        durationMs: Math.max(0, finished.getTime() - started.getTime()),
        events: report?.events ?? 0,
        applied: report?.applied ?? 0,
        compared: report?.compared ?? 0,
        discrepancies: report?.discrepancies ?? 0,
        error,
      });
    } catch (caught) {
      context.log.warn({ err: ensureError(caught) }, 'mirror run not recorded');
    }
  }

  async #continue(context: JobContext): Promise<boolean> {
    try {
      await this.jobs.enqueue(
        'mirror',
        'mirror-pull',
        { trigger: 'continuation' },
        { requestId: context.requestId },
      );
      return true;
    } catch (caught) {
      // The schedule's next tick continues from the stored cursor.
      context.log.warn({ err: ensureError(caught) }, 'mirror continuation not queued');
      return false;
    }
  }
}
