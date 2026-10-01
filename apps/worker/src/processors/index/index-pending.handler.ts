import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { focusScope } from '../shared/focus.js';
import {
  EMBEDDING,
  type EmbeddingSetup,
  type NeighbourFinder,
  SIMILAR_AWARDS,
} from './index-config.js';
import { IndexStore } from './index-store.js';

/**
 * Neighbour computations queued per sweep (legacy NEIGHBOUR_BUDGET): each is
 * about fifteen vector round trips — cheap enough to run unattended,
 * expensive enough to bound.
 */
export const NEIGHBOUR_BUDGET = 40;

/**
 * How long an open tender's neighbour list is trusted (legacy
 * OPEN_REFRESH_HOURS). A stored list cannot notice that a newly parsed award
 * would be a better neighbour; the lists that matter are the few dozen a
 * vendor is reading, so those are refreshed daily and the archive only when
 * the method changes.
 */
export const OPEN_REFRESH_MS = 24 * 60 * 60 * 1000;

/**
 * The indexing sweep: queue `index-notice` / `index-document` for every
 * source whose index entry is missing or stale (new, failed, changed, another
 * model or pipeline), then neighbours for indexed notices without a current
 * list and for open tenders whose list has aged.
 *
 * Without an embedding key every source would fail `not_configured`, so the
 * sweep stops before queueing any of them.
 */
@Injectable()
export class IndexPendingHandler {
  constructor(
    private readonly store: IndexStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    @Inject(EMBEDDING) private readonly embedding: EmbeddingSetup,
    @Inject(SIMILAR_AWARDS) private readonly neighbours: NeighbourFinder,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(payload: JobPayload<'index-pending'>, context: JobContext): Promise<JobResult> {
    if (!this.settings.features.indexing) {
      return { enabled: false };
    }
    const options = { requestId: context.requestId };
    let notices = 0;
    let documents = 0;
    let stoppedEarly: string | null = null;
    if (this.embedding.configured) {
      const pending = await this.store.pendingSources({
        embedModel: this.embedding.embedder.model,
        limit: payload.limit,
      });
      if (pending.noticeIds.length > 0) {
        await this.jobs.enqueueMany(
          'index',
          'index-notice',
          pending.noticeIds.map((noticeId) => ({ noticeId })),
          options,
        );
      }
      if (pending.documentIds.length > 0) {
        await this.jobs.enqueueMany(
          'index',
          'index-document',
          pending.documentIds.map((documentId) => ({ documentId })),
          options,
        );
      }
      notices = pending.noticeIds.length;
      documents = pending.documentIds.length;
    } else {
      stoppedEarly = 'not_configured';
      context.log.info('no embedding key; indexing sweep queues nothing');
    }
    const neighbourIds = await this.#neighbourCandidates();
    if (neighbourIds.length > 0) {
      await this.jobs.enqueueMany(
        'index',
        'compute-neighbours',
        neighbourIds.map((noticeId) => ({ noticeId })),
        options,
      );
    }
    return { enabled: true, notices, documents, neighbours: neighbourIds.length, stoppedEarly };
  }

  /** Notices with no current list first, then open tenders whose list has aged. */
  async #neighbourCandidates(): Promise<string[]> {
    const fresh = await this.neighbours.pendingNotices({ limit: NEIGHBOUR_BUDGET });
    const room = NEIGHBOUR_BUDGET - fresh.length;
    if (room <= 0) {
      return fresh;
    }
    const now = this.clock.now();
    const stale = await this.store.staleOpenNeighbours({
      now,
      members: focusScope(this.settings.features).members,
      staleBefore: new Date(now.getTime() - OPEN_REFRESH_MS),
      limit: room,
    });
    return [...new Set([...fresh, ...stale])];
  }
}
