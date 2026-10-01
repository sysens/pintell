import type { NeighboursReport, ReindexKind, ReindexReport } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import { SIMILAR_AWARDS_ALGO_VERSION } from '@pintell/search';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { JobProducer } from '../../infra/job-producer.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { focusScope } from '../shared/focus.js';
import { EMBEDDING, type EmbeddingSetup } from './index-config.js';
import { IndexScopeStore, type ScopeSelection } from './index-scope-store.js';

/** Where a re-index resumes: notices first (`n:`), then documents (`d:`), each in id order. */
export interface ReindexCursor {
  readonly phase: 'notices' | 'documents';
  readonly afterId: string | null;
}

export function readCursor(kind: ReindexKind, afterId: string | undefined): ReindexCursor {
  if (afterId?.startsWith('d:') === true) {
    return { phase: 'documents', afterId: afterId.slice(2) };
  }
  if (afterId?.startsWith('n:') === true) {
    return { phase: 'notices', afterId: afterId.slice(2) };
  }
  return { phase: kind === 'documents' ? 'documents' : 'notices', afterId: null };
}

/** The focus members a walk is bounded to: null for the whole mirror, [] for an unknown group. */
function scopeMembers(focus: boolean, settings: WorkerSettings): readonly string[] | null {
  return focus ? (focusScope(settings.features).members ?? []) : null;
}

/**
 * Re-index a scope (legacy `archive_to_qdrant --kind/--focus/--limit/--dry-run`):
 * queue `index-notice`/`index-document` for the sources whose index entry is
 * missing or stale, one bounded batch per job. A dry run counts what a real
 * run would queue, which is how the embedding bill is known first. Indexing
 * the same source twice is harmless (the indexer skips unchanged text).
 */
@Injectable()
export class ReindexScopeHandler {
  constructor(
    private readonly store: IndexScopeStore,
    private readonly jobs: JobProducer,
    @Inject(EMBEDDING) private readonly embedding: EmbeddingSetup,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(payload: JobPayload<'reindex-scope'>, context: JobContext): Promise<JobResult> {
    const base: ReindexReport = {
      dryRun: payload.dryRun,
      kind: payload.kind,
      focus: payload.focus,
      notices: 0,
      documents: 0,
      pendingNotices: 0,
      pendingDocuments: 0,
      continued: false,
      stoppedEarly: null,
    };
    // Every index job would skip itself without the switch or fail without a
    // key; a dry run spends nothing, so it still counts and names the reason.
    const stoppedEarly = !this.settings.features.indexing
      ? 'disabled'
      : this.embedding.configured
        ? null
        : 'not_configured';
    if (stoppedEarly !== null && !payload.dryRun) {
      return { ...base, stoppedEarly };
    }
    const selection: ScopeSelection = {
      embedModel: this.embedding.embedder.model,
      members: scopeMembers(payload.focus, this.settings),
    };
    const pending = await this.store.countStale(selection);
    const counted = {
      ...base,
      pendingNotices: payload.kind === 'documents' ? 0 : pending.notices,
      pendingDocuments: payload.kind === 'notices' ? 0 : pending.documents,
      stoppedEarly,
    };
    if (payload.dryRun) {
      const notices = Math.min(payload.limit, counted.pendingNotices);
      const documents = Math.min(payload.limit - notices, counted.pendingDocuments);
      return { ...counted, notices, documents };
    }
    const batch = await this.#batch(payload, selection);
    const options = { requestId: context.requestId };
    await this.jobs.enqueueMany(
      'index',
      'index-notice',
      batch.notices.map((noticeId) => ({ noticeId })),
      options,
    );
    await this.jobs.enqueueMany(
      'index',
      'index-document',
      batch.documents.map((documentId) => ({ documentId })),
      options,
    );
    const queued = batch.notices.length + batch.documents.length;
    const continued = payload.continueUntilDone && queued === payload.limit && batch.next !== null;
    if (continued && batch.next !== null) {
      await this.jobs.enqueue(
        'index',
        'reindex-scope',
        {
          kind: payload.kind,
          focus: payload.focus,
          limit: payload.limit,
          continueUntilDone: true,
          afterId: batch.next,
        },
        options,
      );
    }
    return {
      ...counted,
      notices: batch.notices.length,
      documents: batch.documents.length,
      continued,
    };
  }

  async #batch(
    payload: JobPayload<'reindex-scope'>,
    selection: ScopeSelection,
  ): Promise<{ notices: string[]; documents: string[]; next: string | null }> {
    const cursor = readCursor(payload.kind, payload.afterId);
    const notices =
      cursor.phase === 'notices'
        ? await this.store.staleNotices(selection, cursor.afterId, payload.limit)
        : [];
    const room = payload.limit - notices.length;
    const documents =
      payload.kind !== 'notices' && room > 0
        ? await this.store.staleDocuments(
            selection,
            cursor.phase === 'documents' ? cursor.afterId : null,
            room,
          )
        : [];
    const lastDocument = documents.at(-1);
    const lastNotice = notices.at(-1);
    const next =
      lastDocument !== undefined
        ? `d:${lastDocument}`
        : lastNotice !== undefined
          ? `n:${lastNotice}`
          : null;
    return { notices, documents, next };
  }
}

/**
 * Bulk similar-award neighbours (legacy `compute_similar_awards --all/
 * --recompute/--everywhere`): queue `compute-neighbours` for indexed notices
 * without a current list, or every eligible one with `recompute`. Reads
 * stored vectors only, so no paid switch applies.
 */
@Injectable()
export class RecomputeNeighboursHandler {
  constructor(
    private readonly store: IndexScopeStore,
    private readonly jobs: JobProducer,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(
    payload: JobPayload<'recompute-neighbours'>,
    context: JobContext,
  ): Promise<JobResult> {
    const ids = await this.store.neighbourCandidates({
      algoVersion: SIMILAR_AWARDS_ALGO_VERSION,
      members: scopeMembers(!payload.everywhere, this.settings),
      recompute: payload.recompute,
      afterId: payload.afterId ?? null,
      limit: payload.limit,
    });
    const options = { requestId: context.requestId };
    await this.jobs.enqueueMany(
      'index',
      'compute-neighbours',
      ids.map((noticeId) => ({ noticeId })),
      options,
    );
    const last = ids.at(-1);
    const continued = payload.continueUntilDone && ids.length === payload.limit;
    if (continued && last !== undefined) {
      await this.jobs.enqueue(
        'index',
        'recompute-neighbours',
        {
          everywhere: payload.everywhere,
          recompute: payload.recompute,
          limit: payload.limit,
          continueUntilDone: true,
          afterId: last,
        },
        options,
      );
    }
    const report: NeighboursReport = {
      everywhere: payload.everywhere,
      recompute: payload.recompute,
      queued: ids.length,
      continued,
    };
    return report;
  }
}
