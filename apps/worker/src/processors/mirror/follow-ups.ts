import type { ClaudeClient } from '@pintell/ai';
import { ensureError } from '@pintell/contracts';
import { defaultLayers } from '@pintell/domain/compliance';
import { groupCountries, planNoticeFollowUps } from '@pintell/domain/tenders';
import { dispatchNoticeFollowUps } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { CacheTags } from '../../infra/cache-tags.js';
import { Clock } from '../../infra/clock.js';
import { ErrorReporter } from '../../infra/error-reporter.js';
import { JobProducer } from '../../infra/job-producer.js';
import { CLAUDE_CLIENT, WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext } from '../../runtime/handler.js';
import { DocumentStore } from '../harvest/document-store.js';
import { PublicDocumentFollowUps } from '../harvest/public-document-follow-ups.js';
import type { ApplyOutcome } from './apply-batch.js';
import { MirrorStore } from './store.js';

/** How many eager document copies a pull may still queue. */
export interface EagerBudget {
  remaining: number;
}

/**
 * What a written batch hands on, planned exactly where Pintell's own ingest
 * planned it (docs/MIRROR.md, "Follow-ups"): `planNoticeFollowUps` and
 * `dispatchNoticeFollowUps` for the notices (instant digests, indexing,
 * extraction of new focus opportunities), the harvest's
 * `PublicDocumentFollowUps` for each newly readable document, a sanctions
 * re-screen and a score recompute after reference data moved, the company
 * firms rebuilt after awards moved (`merge-companies`), and the API's
 * tender caches retired (the `tenders` tag, as every sync does). Award parsing
 * and link discovery are the aggregator's now and are never planned. A step
 * that cannot be queued is reported, not thrown: the rows are committed, and
 * the sweeps pick up what was missed (as after a sync).
 */
@Injectable()
export class MirrorFollowUps {
  readonly #documents: PublicDocumentFollowUps;

  constructor(
    private readonly store: MirrorStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    private readonly reporter: ErrorReporter,
    private readonly cache: CacheTags,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(CLAUDE_CLIENT) private readonly claude: ClaudeClient | null,
    documents: DocumentStore,
  ) {
    this.#documents = new PublicDocumentFollowUps(documents, jobs, settings, claude);
  }

  async dispatch(
    outcome: ApplyOutcome,
    context: JobContext,
    eager: EagerBudget,
  ): Promise<string[]> {
    const now = this.clock.now();
    const { features } = this.settings;
    const options = { requestId: context.requestId };
    const queued = new Set<string>();
    const failed = (step: string, error: Error): void => {
      context.log.error({ err: error, followUp: step }, 'mirror follow-up could not be queued');
      this.reporter.captureError(error, { followUp: step, queue: context.queue });
    };
    const step = async (name: string, run: () => Promise<object>): Promise<void> => {
      try {
        await run();
        queued.add(name);
      } catch (caught) {
        failed(name, ensureError(caught));
      }
    };

    if (outcome.applied > 0) {
      // Logged by CacheTags when Redis refuses; the cached lists expire on their own.
      await this.cache.bump('tenders');
    }
    const plan = planNoticeFollowUps(
      { created: outcome.created, updated: outcome.updated },
      { now, flags: features },
    );
    const notices = await dispatchNoticeFollowUps(
      { ...plan, parseAwards: false, discoverLinks: false },
      this.jobs,
      {
        layers: defaultLayers(this.claude !== null),
        requestId: context.requestId,
        onFailure: failed,
      },
    );
    notices.queued.forEach((name) => queued.add(name));

    for (const documentId of outcome.readableDocuments) {
      await step('document', async () => {
        (await this.#documents.queue(documentId, now, context)).forEach((name) => queued.add(name));
        return {};
      });
    }
    if (eager.remaining > 0 && outcome.readableDocuments.length > 0) {
      // Bounded per pull: copies are a convenience for the viewer, never a backlog.
      await step('mirror-document-bytes', async () => {
        const members = groupCountries(features.focusCountryGroup);
        const focus = (
          await this.store.focusDocuments(outcome.readableDocuments, now, members)
        ).slice(0, eager.remaining);
        eager.remaining -= focus.length;
        if (focus.length === 0) {
          return [];
        }
        return this.jobs.enqueueMany(
          'mirror',
          'mirror-document-bytes',
          focus.map((documentId) => ({ documentId, reason: 'eager' as const })),
          options,
        );
      });
    }
    if (outcome.sanctions) {
      await step('screen-organizations', () =>
        this.jobs.enqueue('maintenance', 'screen-organizations', {}, options),
      );
    }
    if (outcome.noticeIds.length > 0 || outcome.projectIds.length > 0) {
      // Tender risk radar (docs/RADAR.md): one run per touched project (its notices, or the
      // project itself: a new one, or new documents such as an ISR), notices without one apart.
      await step('radar', async () => {
        const targets = await this.store.radarTargets({
          noticeIds: outcome.noticeIds,
          projectIds: outcome.projectIds,
        });
        const projects = targets.projectIds.map((projectId) => ({ projectId, refresh: false }));
        await this.jobs.enqueueMany('enrich', 'radar-project', projects, options);
        if (targets.noticeIds.length > 0) {
          await this.jobs.enqueue(
            'enrich',
            'radar-notices',
            { noticeIds: targets.noticeIds.slice(0, 500) },
            options,
          );
        }
        return {};
      });
    }
    if (outcome.sanctions) {
      await step('radar-sweep', () => this.jobs.enqueue('enrich', 'radar-sweep', {}, options));
    }
    if (outcome.awards) {
      await step('merge-companies', () =>
        this.jobs.enqueue('maintenance', 'merge-companies', {}, options),
      );
    }
    if (outcome.fxRates) {
      await step('recompute-scores', () =>
        this.jobs.enqueue('maintenance', 'recompute-scores', {}, options),
      );
    }
    return [...queued];
  }
}
