import type { ClaudeClient } from '@pintell/ai';
import { defaultLayers } from '@pintell/domain/compliance';

import type { WorkerSettings } from '../../config/env.js';
import type { JobProducer } from '../../infra/job-producer.js';
import type { JobContext } from '../../runtime/handler.js';
import { documentReadScope } from '../shared/focus.js';
import type { DocumentStore } from './document-store.js';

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

  async queue(documentId: string, now: Date, context: JobContext): Promise<string[]> {
    const { features } = this.settings;
    const options = { requestId: context.requestId };
    const queued: string[] = [];
    if (features.indexing) {
      await this.jobs.enqueue('index', 'index-document', { documentId }, options);
      queued.push('index-document');
    }
    const scope = documentReadScope(features);
    const noticeIds =
      scope === null ? [] : await this.store.openNoticesLinking(documentId, now, scope);
    if (noticeIds.length > 0) {
      const layers = [...defaultLayers(this.claude !== null)];
      await this.jobs.enqueueMany(
        'extract',
        'extract-notice',
        noticeIds.map((noticeId) => ({ noticeId, layers, reason: 'new_document' as const })),
        options,
      );
      queued.push('extract-notice');
    }
    return queued;
  }
}
