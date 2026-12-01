import {
  type ClaudeClient,
  EvidenceReader,
  type ModelSettings,
  ProjectReader,
  SimilarityJudge,
} from '@pintell/ai';
import { Injectable, Module } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { CLAUDE_CLIENT, WORKER_SETTINGS } from '../../infra/tokens.js';
import { DocumentStore, DrizzleDocumentStore } from '../harvest/document-store.js';
import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
import { CheckExpertEvidenceHandler, EVIDENCE_READER } from './check-expert-evidence.handler.js';
import { DrizzleExtractionStore } from './drizzle-extraction-store.js';
import { DrizzleEvidenceStore, EvidenceStore } from './evidence-store.js';
import { DrizzleExpertSearchStore, ExpertSearchStore } from './expert-search-store.js';
import {
  createExtractor,
  createTranscriber,
  EXTRACTION_MODEL_SETTINGS,
  extractionModel,
  extractionModelSettings,
  REQUIREMENT_EXTRACTOR,
  SCAN_TRANSCRIBER,
} from './extract-config.js';
import { ExtractNoticeHandler } from './extract-notice.handler.js';
import { ExtractPendingHandler } from './extract-pending.handler.js';
import { ExtractUploadHandler } from './extract-upload.handler.js';
import { ExtractionStore } from './extraction-store.js';
import { FollowUpQueue } from './follow-ups.js';
import { JudgeSimilarityHandler, SIMILARITY_JUDGE } from './judge-similarity.handler.js';
import { LookupExpertHandler, PEOPLE_DATA, PROJECT_READER } from './lookup-expert.handler.js';
import { DrizzleExpertLookupStore, ExpertLookupStore } from './lookup-store.js';
import { TregClient } from './people-data.js';
import { DrizzlePublicScanStore, PublicScanStore } from './public-scan-store.js';
import { PublicScanSweep } from './public-scan-sweep.js';
import { PublicScanTranscription } from './public-scan-transcription.js';
import { ReadExpertSearchHandler } from './read-expert-search.handler.js';
import { ScanQuoteCheck } from './scan-quote-check.js';
import { DrizzleScanStore, ScanStore } from './scan-store.js';
import { DrizzleSimilarityStore, SimilarityStore } from './similarity-store.js';
import { EXTRACTION_MODEL, EXTRACTION_SPEND_CAPS, SpendGuard, spendCaps } from './spend-cap.js';
import { DrizzleSpendLedger, SpendLedger } from './spend-ledger.js';
import { SummariseNoticeHandler } from './summarise-notice.handler.js';
import { TranscribeDocumentHandler } from './transcribe-document.handler.js';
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
    evidence: CheckExpertEvidenceHandler,
    lookup: LookupExpertHandler,
    summary: SummariseNoticeHandler,
    similarity: JudgeSimilarityHandler,
    transcription: TranscribeDocumentHandler,
  ) {
    this.handlers = queueProcessor('extract', {
      'extract-notice': (payload, context) => notice.handle(payload, context),
      'extract-pending': (payload, context) => pending.handle(payload, context),
      'extract-upload': (payload, context) => upload.handle(payload, context),
      'read-expert-search': (payload, context) => expertSearch.handle(payload, context),
      'transcribe-document': (payload, context) => transcription.handle(payload, context),
      'check-expert-evidence': (payload, context) => evidence.handle(payload, context),
      'lookup-expert': (payload, context) => lookup.handle(payload, context),
      'summarise-notice': (payload, context) => summary.handle(payload, context),
      'judge-similarity': (payload, context) => similarity.handle(payload, context),
    }).handlers;
  }
}

/**
 * Requirement extraction — the AI pipeline's `extract` queue (L-21..L-31):
 * notice passes, private uploads, the transcription of scans (an
 * organization's and the public ones the sweep queues), summaries, the sweep
 * and the similarity check an organization asks for (M3 §4.3).
 */
@Module({
  providers: [
    { provide: ExtractionStore, useClass: DrizzleExtractionStore },
    { provide: UploadQuota, useClass: DrizzleUploadQuota },
    { provide: ExpertSearchStore, useClass: DrizzleExpertSearchStore },
    { provide: SimilarityStore, useClass: DrizzleSimilarityStore },
    { provide: SpendLedger, useClass: DrizzleSpendLedger },
    { provide: ScanStore, useClass: DrizzleScanStore },
    { provide: PublicScanStore, useClass: DrizzlePublicScanStore },
    // Which open notices link a document, for handing a transcribed public scan on.
    { provide: DocumentStore, useClass: DrizzleDocumentStore },
    { provide: EvidenceStore, useClass: DrizzleEvidenceStore },
    { provide: ExpertLookupStore, useClass: DrizzleExpertLookupStore },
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
      provide: EVIDENCE_READER,
      useFactory: (client: ClaudeClient | null, settings: Partial<ModelSettings>) =>
        client === null ? null : new EvidenceReader(client, settings),
      inject: [CLAUDE_CLIENT, EXTRACTION_MODEL_SETTINGS],
    },
    {
      provide: PROJECT_READER,
      useFactory: (client: ClaudeClient | null, settings: Partial<ModelSettings>) =>
        client === null ? null : new ProjectReader(client, settings),
      inject: [CLAUDE_CLIENT, EXTRACTION_MODEL_SETTINGS],
    },
    {
      // The people-data gateway: absent without a token, and lookups then fail as disabled.
      provide: PEOPLE_DATA,
      useFactory: (settings: WorkerSettings) =>
        settings.tregToken === undefined ? null : new TregClient(settings.tregToken),
      inject: [WORKER_SETTINGS],
    },
    {
      provide: REQUIREMENT_EXTRACTOR,
      useFactory: (client: ClaudeClient | null, settings: Partial<ModelSettings>) =>
        createExtractor(client, settings),
      inject: [CLAUDE_CLIENT, EXTRACTION_MODEL_SETTINGS],
    },
    {
      provide: SCAN_TRANSCRIBER,
      useFactory: (client: ClaudeClient | null, settings: Partial<ModelSettings>) =>
        createTranscriber(client, settings),
      inject: [CLAUDE_CLIENT, EXTRACTION_MODEL_SETTINGS],
    },
    { provide: EXTRACTION_SPEND_CAPS, useFactory: () => spendCaps() },
    SpendGuard,
    FollowUpQueue,
    ScanQuoteCheck,
    PublicScanSweep,
    PublicScanTranscription,
    ExtractNoticeHandler,
    ExtractPendingHandler,
    ExtractUploadHandler,
    ReadExpertSearchHandler,
    CheckExpertEvidenceHandler,
    LookupExpertHandler,
    TranscribeDocumentHandler,
    SummariseNoticeHandler,
    JudgeSimilarityHandler,
    ExtractProcessor,
    { provide: queueProcessorToken('extract'), useExisting: ExtractProcessor },
  ],
})
export class ExtractModule {}
