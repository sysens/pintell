import { type ClaudeClient, type ModelSettings, SimilarityJudge } from '@pintell/ai';
import { Injectable, Module } from '@nestjs/common';

import { CLAUDE_CLIENT } from '../../infra/tokens.js';
import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
import { DrizzleExtractionStore } from './drizzle-extraction-store.js';
import { DrizzleExpertSearchStore, ExpertSearchStore } from './expert-search-store.js';
import {
  createExtractor,
  EXTRACTION_MODEL_SETTINGS,
  extractionModel,
  extractionModelSettings,
  REQUIREMENT_EXTRACTOR,
} from './extract-config.js';
import { ExtractNoticeHandler } from './extract-notice.handler.js';
import { ExtractPendingHandler } from './extract-pending.handler.js';
import { ExtractUploadHandler } from './extract-upload.handler.js';
import { ExtractionStore } from './extraction-store.js';
import { FollowUpQueue } from './follow-ups.js';
import { JudgeSimilarityHandler, SIMILARITY_JUDGE } from './judge-similarity.handler.js';
import { ReadExpertSearchHandler } from './read-expert-search.handler.js';
import { DrizzleSimilarityStore, SimilarityStore } from './similarity-store.js';
import { EXTRACTION_MODEL, EXTRACTION_SPEND_CAPS, SpendGuard, spendCaps } from './spend-cap.js';
import { DrizzleSpendLedger, SpendLedger } from './spend-ledger.js';
import { SummariseNoticeHandler } from './summarise-notice.handler.js';
import { DrizzleUploadQuota, UploadQuota } from './upload-quota.js';

@Injectable()
export class ExtractProcessor implements QueueProcessor {
  readonly queue = 'extract';
  readonly handlers: ReadonlyMap<string, BoundHandler>;

  constructor(
    notice: ExtractNoticeHandler,
    pending: ExtractPendingHandler,
    upload: ExtractUploadHandler,
    expertSearch: ReadExpertSearchHandler,
    summary: SummariseNoticeHandler,
    similarity: JudgeSimilarityHandler,
  ) {
    this.handlers = queueProcessor('extract', {
      'extract-notice': (payload, context) => notice.handle(payload, context),
      'extract-pending': (payload, context) => pending.handle(payload, context),
      'extract-upload': (payload, context) => upload.handle(payload, context),
      'read-expert-search': (payload, context) => expertSearch.handle(payload, context),
      'summarise-notice': (payload, context) => summary.handle(payload, context),
      'judge-similarity': (payload, context) => similarity.handle(payload, context),
    }).handlers;
  }
}

/**
 * Requirement extraction — the AI pipeline's `extract` queue (L-21..L-31):
 * notice passes, private uploads, summaries, the sweep and the similarity
 * check an organization asks for (M3 §4.3).
 */
@Module({
  providers: [
    { provide: ExtractionStore, useClass: DrizzleExtractionStore },
    { provide: UploadQuota, useClass: DrizzleUploadQuota },
    { provide: ExpertSearchStore, useClass: DrizzleExpertSearchStore },
    { provide: SimilarityStore, useClass: DrizzleSimilarityStore },
    { provide: SpendLedger, useClass: DrizzleSpendLedger },
    // Parsed once, at boot: a model without a price stops the worker here.
    { provide: EXTRACTION_MODEL_SETTINGS, useFactory: () => extractionModelSettings() },
    {
      provide: EXTRACTION_MODEL,
      useFactory: (settings: Partial<ModelSettings>) => extractionModel(settings),
      inject: [EXTRACTION_MODEL_SETTINGS],
    },
    {
      provide: SIMILARITY_JUDGE,
      useFactory: (client: ClaudeClient | null, settings: Partial<ModelSettings>) =>
        client === null ? null : new SimilarityJudge(client, settings),
      inject: [CLAUDE_CLIENT, EXTRACTION_MODEL_SETTINGS],
    },
    {
      provide: REQUIREMENT_EXTRACTOR,
      useFactory: (client: ClaudeClient | null, settings: Partial<ModelSettings>) =>
        createExtractor(client, settings),
      inject: [CLAUDE_CLIENT, EXTRACTION_MODEL_SETTINGS],
    },
    { provide: EXTRACTION_SPEND_CAPS, useFactory: () => spendCaps() },
    SpendGuard,
    FollowUpQueue,
    ExtractNoticeHandler,
    ExtractPendingHandler,
    ExtractUploadHandler,
    ReadExpertSearchHandler,
    SummariseNoticeHandler,
    JudgeSimilarityHandler,
    ExtractProcessor,
    { provide: queueProcessorToken('extract'), useExisting: ExtractProcessor },
  ],
})
export class ExtractModule {}
