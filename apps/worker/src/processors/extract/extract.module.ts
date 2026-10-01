import type { ClaudeClient } from '@pintell/ai';
import { Injectable, Module } from '@nestjs/common';

import { CLAUDE_CLIENT } from '../../infra/tokens.js';
import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
import { DrizzleExtractionStore } from './drizzle-extraction-store.js';
import {
  createExtractor,
  extractionModelSettings,
  REQUIREMENT_EXTRACTOR,
} from './extract-config.js';
import { ExtractNoticeHandler } from './extract-notice.handler.js';
import { ExtractPendingHandler } from './extract-pending.handler.js';
import { ExtractUploadHandler } from './extract-upload.handler.js';
import { ExtractionStore } from './extraction-store.js';
import { FollowUpQueue } from './follow-ups.js';
import { EXTRACTION_SPEND_CAPS, SpendGuard, spendCaps } from './spend-cap.js';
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
    summary: SummariseNoticeHandler,
  ) {
    this.handlers = queueProcessor('extract', {
      'extract-notice': (payload, context) => notice.handle(payload, context),
      'extract-pending': (payload, context) => pending.handle(payload, context),
      'extract-upload': (payload, context) => upload.handle(payload, context),
      'summarise-notice': (payload, context) => summary.handle(payload, context),
    }).handlers;
  }
}

/**
 * Requirement extraction — the AI pipeline's `extract` queue (L-21..L-31):
 * notice passes, private uploads, summaries and the sweep.
 */
@Module({
  providers: [
    { provide: ExtractionStore, useClass: DrizzleExtractionStore },
    { provide: UploadQuota, useClass: DrizzleUploadQuota },
    {
      provide: REQUIREMENT_EXTRACTOR,
      useFactory: (client: ClaudeClient | null) =>
        createExtractor(client, extractionModelSettings()),
      inject: [CLAUDE_CLIENT],
    },
    { provide: EXTRACTION_SPEND_CAPS, useFactory: () => spendCaps() },
    SpendGuard,
    FollowUpQueue,
    ExtractNoticeHandler,
    ExtractPendingHandler,
    ExtractUploadHandler,
    SummariseNoticeHandler,
    ExtractProcessor,
    { provide: queueProcessorToken('extract'), useExisting: ExtractProcessor },
  ],
})
export class ExtractModule {}
