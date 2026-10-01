import { chunkSentences } from '@pintell/documents/chunking';
import { isAward, isOpen, isOpportunity } from '@pintell/domain/tenders';
import { canonical } from '@pintell/domain/text';
import type { JobPayload } from '@pintell/jobs';
import { contentHash, noticeSourceKey } from '@pintell/search';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { type FollowUpStep, FollowUpQueue } from '../extract/follow-ups.js';
import { compact } from './document-chunking.js';
import {
  CHUNK_INDEXER,
  EMBEDDING,
  type EmbeddingSetup,
  type SourceIndexer,
} from './index-config.js';
import { indexResultSummary } from './index-results.js';
import { IndexStore } from './index-store.js';

/**
 * Embeds one notice body (L-34): canonical text, the staleness check before
 * any chunking, sentence chunks, then one transactional write. Award notices
 * are filed as `award` so the similar-awards search can scan them alone.
 *
 * An open opportunity then gets its similar-award neighbours (L-39): it has
 * none to find until its own chunks exist, and it is the notice a vendor is
 * reading. Other notices are covered by the `index-pending` sweep.
 */
@Injectable()
export class IndexNoticeHandler {
  constructor(
    private readonly store: IndexStore,
    private readonly jobs: JobProducer,
    private readonly followUps: FollowUpQueue,
    private readonly clock: Clock,
    @Inject(CHUNK_INDEXER) private readonly indexer: SourceIndexer,
    @Inject(EMBEDDING) private readonly embedding: EmbeddingSetup,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(payload: JobPayload<'index-notice'>, context: JobContext): Promise<JobResult> {
    if (!this.settings.features.indexing) {
      return { skipped: 'indexing_disabled' };
    }
    const notice = await this.store.notice(payload.noticeId);
    if (notice === null) {
      return { skipped: 'missing' };
    }
    const { embedder } = this.embedding;
    const text = canonical(notice.bodyHtml);
    const sourceKey = noticeSourceKey(notice.id);
    const hash = contentHash(text);
    const decision = await this.indexer.decide({
      sourceKey,
      contentHash: hash,
      embedModel: embedder.model,
    });
    // A current source is passed without chunks: the indexer re-decides,
    // finds it current, re-stamps its filter columns and marks it checked.
    // Only this job (deduplicated per notice) writes this source key.
    const result = await this.indexer.indexSource({
      sourceKey,
      kind: isAward(notice.noticeType) ? 'award' : 'notice',
      noticeId: notice.id,
      contentHash: hash,
      chunks: decision.index ? compact(chunkSentences(text)) : [],
      embedder,
      signal: context.signal,
    });
    if (result.status === 'failed') {
      context.log.warn(
        { noticeId: notice.id, failure: result.failure, err: result.error },
        'notice not indexed',
      );
    }
    const stamped =
      result.status === 'indexed' ? await this.indexer.stampClassification([notice.id]) : 0;
    const steps: FollowUpStep[] = [];
    const indexed = result.status === 'indexed' || result.status === 'skipped';
    if (
      indexed &&
      isOpportunity(notice.noticeType) &&
      isOpen(notice.deadlineAt, this.clock.now()) === true
    ) {
      steps.push({
        name: 'compute-neighbours',
        run: () =>
          this.jobs.enqueue(
            'index',
            'compute-neighbours',
            { noticeId: notice.id },
            { requestId: context.requestId },
          ),
      });
    }
    const queued = await this.followUps.dispatch(steps, context);
    return { ...indexResultSummary(result), stamped, followUps: queued };
  }
}
