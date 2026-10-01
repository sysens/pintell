import type { JsonObject } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { focusScope } from '../shared/focus.js';
import { noticeLinks, registration, scheduleFetches } from './document-links.js';
import { LinkStore } from './link-store.js';

/**
 * Registers the documents the open focus notices link to (L-17) and the
 * projects' ESRS files (with `HARVEST_PROJECT_DOCUMENTS`, the readable
 * documents of live focus projects too), then queues a
 * `fetch-document` for every document whose backoff has elapsed.
 *
 * Registering is not fetching: it only writes `pending` rows, so the metered
 * half stays bounded by its own batch (`fetchLimit`, 100 by default: every
 * ten minutes that is 600 an hour, gentle per host). Borrower-hosted links
 * expire when a tender closes, which is why the sweep runs every ten minutes.
 * An operator runs either half alone (legacy `harvest_documents --discover` /
 * `--fetch N`).
 */
@Injectable()
export class DiscoverLinksHandler {
  constructor(
    private readonly store: LinkStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(payload: JobPayload<'discover-links'>, context: JobContext): Promise<JobResult> {
    const now = this.clock.now();
    const harvestEnabled = this.settings.features.harvest;
    const discovered = payload.mode === 'fetch' ? {} : await this.#discover(payload.limit, now);
    // With HARVEST_ENABLED off links are still registered: that is metadata,
    // not a request to anybody's server.
    const fetching = payload.mode !== 'discover' && harvestEnabled;
    const storage = fetching ? await this.#storage(context) : { storageFull: false };
    const fetchesQueued =
      fetching && !storage.storageFull
        ? await this.#queueFetches(payload.fetchLimit, now, context)
        : 0;
    return { mode: payload.mode, harvestEnabled, ...discovered, ...storage, fetchesQueued };
  }

  /**
   * The storage guard: past `DOCUMENT_STORAGE_MAX_GB` no new document is
   * fetched (links are still registered, and queued fetches finish), so a
   * runaway harvest fills no disk. Free space on the storage volume is not
   * read: object storage (MinIO, R2) does not report it to a client.
   */
  async #storage(context: JobContext): Promise<{ storageFull: boolean; storedBytes: number }> {
    const storedBytes = await this.store.storedBytes();
    const limit = this.settings.tunables.harvest.storageMaxBytes;
    const storageFull = storedBytes >= limit;
    if (storageFull) {
      context.log.warn(
        { storedBytes, limitBytes: limit },
        'document storage is past DOCUMENT_STORAGE_MAX_GB; no new document fetched',
      );
    }
    return { storageFull, storedBytes };
  }

  async #discover(limit: number, now: Date): Promise<JsonObject> {
    const scope = focusScope(this.settings.features);
    const bodies = await this.store.openNoticeBodies(limit, now, scope.members);
    let linksFound = 0;
    let noticeDocuments = 0;
    for (const notice of bodies) {
      const links = noticeLinks(notice.bodyHtml);
      linksFound += links.length;
      noticeDocuments += await this.store.register(links, notice.id);
    }
    // The limit counts new rows: known URLs are filtered out in SQL, so each
    // sweep advances instead of re-reading the same slice (legacy D66: 848 of
    // 1 559 project documents were unreachable by an unordered slice).
    const projectLinks = await this.store.unregisteredProjectLinks(limit, {
      projectDocuments: this.settings.tunables.harvest.projectDocuments,
      members: scope.members,
      now,
    });
    const projectDocuments = await this.store.register(
      projectLinks.flatMap((link) => {
        const found = registration(link.url, link.kind, link.title);
        return found === null ? [] : [found];
      }),
      null,
    );
    return { noticesScanned: bodies.length, linksFound, noticeDocuments, projectDocuments };
  }

  async #queueFetches(limit: number, now: Date, context: JobContext): Promise<number> {
    const due = await this.store.dueDocuments(limit, now);
    const byDelay = new Map<number, string[]>();
    for (const fetch of scheduleFetches(due, this.settings.tunables.harvest.perHostDelayMs)) {
      byDelay.set(fetch.delayMs, [...(byDelay.get(fetch.delayMs) ?? []), fetch.documentId]);
    }
    let queued = 0;
    for (const [delayMs, ids] of byDelay) {
      const jobs = await this.jobs.enqueueMany(
        'harvest',
        'fetch-document',
        ids.map((documentId) => ({ documentId })),
        { requestId: context.requestId, ...(delayMs > 0 ? { delayMs } : {}) },
      );
      queued += jobs.filter((job) => !job.deduplicated).length;
    }
    return queued;
  }
}
