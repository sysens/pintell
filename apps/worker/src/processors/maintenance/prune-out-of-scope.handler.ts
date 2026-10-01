import { ensureError, type PruneReport } from '@pintell/contracts';
import { ObjectStore } from '@pintell/documents/storage';
import { ingestScope } from '@pintell/domain/tenders';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { CacheTags } from '../../infra/cache-tags.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { outOfScope, pruneGate } from './prune.js';
import { PruneStore } from './prune-store.js';

/**
 * Batches of this size are deleted in their own statement: one DELETE over
 * hundreds of thousands of rows held locks for minutes and took the legacy
 * API down with it.
 */
const BATCH = 1000;
const MAX_REPORTED_COUNTRIES = 50;

/**
 * Drops World Bank notices outside the focus group (L-07), with their
 * awards, links and scores by cascade, then the mirrored documents no notice
 * links any more (and their bytes when no other row shares them, unless
 * `keepBlobs`), projects no notice references, and the archive partitions of
 * departed countries.
 *
 * A dry run unless `apply` is set. Refuses outright unless the ingest gate is
 * on with a known group: without it the next sync restores what this deletes,
 * and an unknown group would delete the whole mirror.
 *
 * ADB and EBRD rows are left alone: their listings hold open notices only,
 * and a pruned row there would be re-read from its detail page every tick.
 * Uploaded documents are never touched.
 */
@Injectable()
export class PruneOutOfScopeHandler {
  constructor(
    private readonly store: PruneStore,
    @Inject(ObjectStore) private readonly objects: Pick<ObjectStore, 'deleteObject'>,
    private readonly cache: CacheTags,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(payload: JobPayload<'prune-out-of-scope'>, context: JobContext): Promise<JobResult> {
    const { features } = this.settings;
    const gate = pruneGate(
      ingestScope(features.ingestFocusOnly ? features.focusCountryGroup : null),
    );
    if (!gate.allowed) {
      context.log.warn({ reason: gate.reason, group: features.focusCountryGroup }, 'prune refused');
      return { refused: true, reason: gate.reason };
    }
    const apply = payload.apply;
    let scanned = 0;
    let doomed = 0;
    let deleted = 0;
    const countries = new Set<string>();
    let afterId: string | null = null;
    for (;;) {
      context.signal.throwIfAborted();
      const page = await this.store.scan(afterId, BATCH);
      if (page.length === 0) {
        break;
      }
      scanned += page.length;
      afterId = page.at(-1)?.id ?? null;
      const found = outOfScope(page, gate.allows);
      doomed += found.ids.length;
      found.countries.forEach((country) => countries.add(country));
      if (apply) {
        deleted += await this.store.deleteNotices(found.ids);
      }
    }
    const report = {
      dryRun: !apply,
      group: features.focusCountryGroup,
      scanned,
      outOfScope: doomed,
      countries: [...countries].sort().slice(0, MAX_REPORTED_COUNTRIES),
      keepBlobs: payload.keepBlobs,
    } satisfies PruneReport;
    if (!apply) {
      return report;
    }
    const partitions = (await this.store.countryPartitions()).filter(
      (partition) => !gate.allows([partition.country]),
    );
    const removed = {
      notices: deleted,
      ...(await this.#deleteOrphanDocuments(payload.keepBlobs, context)),
      projects: await this.store.deleteOrphanProjects(),
      partitions: await this.store.deletePartitions(partitions.map((partition) => partition.id)),
    };
    await this.cache.bump('tenders');
    context.log.info(removed, 'prune applied; run VACUUM ANALYZE to return the space');
    return { ...report, removed } satisfies PruneReport;
  }

  /**
   * Orphaned rows always go; their bytes stay when `keepBlobs` asks (legacy
   * `--keep-blobs`: an operator keeping the files for an offline copy).
   */
  async #deleteOrphanDocuments(
    keepBlobs: boolean,
    context: JobContext,
  ): Promise<{
    readonly documents: number;
    readonly blobs: number;
    readonly blobFailures: number;
  }> {
    const removed = await this.store.deleteOrphanDocuments();
    let blobs = 0;
    let blobFailures = 0;
    if (keepBlobs) {
      return { documents: removed.length, blobs, blobFailures };
    }
    for (const document of removed) {
      if (document.sha256 === null || document.storageKey === null) {
        continue;
      }
      if (await this.store.bytesStillReferenced(document.sha256)) {
        continue;
      }
      try {
        await this.objects.deleteObject(document.storageKey);
        blobs += 1;
      } catch (caught) {
        // The row is gone; an orphaned object costs storage, not correctness,
        // and a bucket lifecycle rule or the next prune can reclaim it.
        blobFailures += 1;
        context.log.warn(
          { err: ensureError(caught), key: document.storageKey },
          'orphan object not deleted',
        );
      }
    }
    return { documents: removed.length, blobs, blobFailures };
  }
}
