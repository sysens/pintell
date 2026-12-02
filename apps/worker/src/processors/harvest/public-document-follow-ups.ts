import type { ClaudeClient } from '@pintell/ai';
import { defaultLayers } from '@pintell/domain/compliance';

import type { WorkerSettings } from '../../config/env.js';
import type { JobProducer } from '../../infra/job-producer.js';
import type { JobContext } from '../../runtime/handler.js';
import { documentReadScope } from '../shared/focus.js';
import type { DocumentStore } from './document-store.js';

/**
 * How long a notice's read waits after a new document. Documents come in
 * bursts (2026-12-02: five files of EBRD-36513076 within two minutes, each
 * starting a whole L3 read of about $2); the reads queued meanwhile join the
 * waiting one (`extract-notice` deduplication), so the burst is read once.
 */
export const NEW_DOCUMENT_SETTLE_MS = 5 * 60_000;

/** How a document is handed on; the defaults are a newly readable document's. */
export interface HandOn {
  /** Queue `index-document` for it (false when the document itself has no new text). */
  readonly index?: boolean;
  /** Notices left out: read later, when what they still wait for arrives. */
  readonly except?: ReadonlySet<string>;
}

/**
 * What a readable public document is handed on to, whether the harvest
 * fetched it or an operator uploaded it: indexing when its switch is on, and
 * extraction of the open notices linking it that `documentReadScope` names.
 * Built by each handler from its own dependencies.
 */
export class PublicDocumentFollowUps {
  constructor(
    private readonly store: Pick<DocumentStore, 'openNoticesLinking'>,
    private readonly jobs: JobProducer,
    private readonly settings: WorkerSettings,
    private readonly claude: ClaudeClient | null,
  ) {}

  async queue(
    documentId: string,
    now: Date,
    context: JobContext,
    handOn: HandOn = {},
  ): Promise<string[]> {
    const { features } = this.settings;
    const options = { requestId: context.requestId };
    const queued: string[] = [];
    if (features.indexing && handOn.index !== false) {
      await this.jobs.enqueue('index', 'index-document', { documentId }, options);
      queued.push('index-document');
    }
    const noticeIds = (
      await this.store.openNoticesLinking(documentId, now, documentReadScope(features))
    ).filter((noticeId) => handOn.except?.has(noticeId) !== true);
    if (noticeIds.length > 0) {
      const layers = [...defaultLayers(this.claude !== null)];
      await this.jobs.enqueueMany(
        'extract',
        'extract-notice',
        noticeIds.map((noticeId) => ({ noticeId, layers, reason: 'new_document' as const })),
        { ...options, delayMs: NEW_DOCUMENT_SETTLE_MS },
      );
      queued.push('extract-notice');
    }
    return queued;
  }
}
