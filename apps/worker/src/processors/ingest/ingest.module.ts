import { Injectable, Module } from '@nestjs/common';

import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
import { DocumentStore, DrizzleDocumentStore } from '../harvest/document-store.js';
import { DrizzleLinkStore, LinkStore } from '../harvest/link-store.js';
import { BackfillSliceHandler } from './backfill-slice.handler.js';
import { CaptureEbrdFilesHandler } from './capture-ebrd-files.handler.js';
import {
  CapturedDocumentStore,
  CapturedFiles,
  DrizzleCapturedDocumentStore,
} from './captured-files.js';
import {
  DrizzleEbrdFilesStore,
  EbrdFileChecks,
  EbrdFilesStore,
  RedisEbrdFileChecks,
} from './ebrd-files-store.js';
import { FollowUpDispatcher } from './follow-ups.js';
import { AiibFeedStateStore, RedisAiibFeedStateStore } from './aiib-feed-state.js';
import { DrizzleForecastStore, ForecastStore } from './forecast-store.js';
import { ListingExtras } from './listing-extras.js';
import { DrizzleNoticeStore, NoticeStore } from './notice-store.js';
import { NoticeWriter } from './notice-writer.js';
import { DrizzlePartitionStore, PartitionStore } from './partition-store.js';
import { DrizzleProjectStore, ProjectStore } from './project-store.js';
import {
  DrizzleFxRateStore,
  EcbRatesFeed,
  FxRateStore,
  RatesFeed,
  RefreshFxHandler,
} from './refresh-fx.handler.js';
import {
  DrizzleSanctionsStore,
  HttpSanctionsFeed,
  RefreshSanctionsHandler,
  SanctionsFeed,
  SanctionsStore,
} from './refresh-sanctions.handler.js';
import { RefreshSourceLogosHandler } from './refresh-source-logos.handler.js';
import { DrizzleSourceLogoStore, SourceLogoStore } from './source-logo-store.js';
import { SyncListingHandlers } from './sync-listing.handler.js';
import { SyncAiibHandler } from './sync-aiib.handler.js';
import { DrizzleSourceProjectStore, SourceProjectStore } from './source-project-store.js';
import { SyncProjectHandler } from './sync-project.handler.js';
import { DrizzleSyncRunStore, SyncRunStore } from './sync-run-store.js';
import { SyncWorldBankPipelineHandler } from './sync-worldbank-pipeline.handler.js';
import { SyncWorldBankHandler } from './sync-worldbank.handler.js';
import { Upstreams } from './upstreams.js';

@Injectable()
export class IngestProcessor implements QueueProcessor {
  readonly queue = 'ingest';
  readonly handlers: ReadonlyMap<string, BoundHandler>;

  constructor(
    worldBank: SyncWorldBankHandler,
    pipeline: SyncWorldBankPipelineHandler,
    listing: SyncListingHandlers,
    aiib: SyncAiibHandler,
    backfill: BackfillSliceHandler,
    project: SyncProjectHandler,
    fx: RefreshFxHandler,
    logos: RefreshSourceLogosHandler,
    sanctions: RefreshSanctionsHandler,
    ebrdFiles: CaptureEbrdFilesHandler,
  ) {
    this.handlers = queueProcessor('ingest', {
      'sync-worldbank': (payload, context) => worldBank.handle(payload, context),
      'sync-worldbank-pipeline': (payload, context) => pipeline.handle(payload, context),
      'sync-adb': (payload, context) => listing.adb(payload, context),
      'sync-ebrd': (payload, context) => listing.ebrd(payload, context),
      'sync-aiib': (payload, context) => aiib.handle(payload, context),
      'capture-ebrd-files': (payload, context) => ebrdFiles.handle(payload, context),
      'backfill-slice': (payload, context) => backfill.handle(payload, context),
      'sync-project': (payload, context) => project.handle(payload, context),
      'refresh-fx': (payload, context) => fx.handle(payload, context),
      'refresh-source-logos': (payload, context) => logos.handle(payload, context),
      'refresh-sanctions': (_payload, context) => sanctions.handle(context),
    }).handlers;
  }
}

/** Upstream syncs, the archive backfill, project mirroring, FX (L-01..L-09) and bank logos. */
@Module({
  providers: [
    Upstreams,
    NoticeWriter,
    FollowUpDispatcher,
    ListingExtras,
    CapturedFiles,
    { provide: NoticeStore, useClass: DrizzleNoticeStore },
    { provide: SyncRunStore, useClass: DrizzleSyncRunStore },
    { provide: AiibFeedStateStore, useClass: RedisAiibFeedStateStore },
    { provide: PartitionStore, useClass: DrizzlePartitionStore },
    { provide: ProjectStore, useClass: DrizzleProjectStore },
    { provide: SourceProjectStore, useClass: DrizzleSourceProjectStore },
    { provide: CapturedDocumentStore, useClass: DrizzleCapturedDocumentStore },
    { provide: EbrdFilesStore, useClass: DrizzleEbrdFilesStore },
    { provide: EbrdFileChecks, useClass: RedisEbrdFileChecks },
    // The harvest's document and link stores: captured files and cited pages
    // are written into the same tables the harvest keeps.
    { provide: DocumentStore, useClass: DrizzleDocumentStore },
    { provide: LinkStore, useClass: DrizzleLinkStore },
    { provide: RatesFeed, useClass: EcbRatesFeed },
    { provide: FxRateStore, useClass: DrizzleFxRateStore },
    { provide: SourceLogoStore, useClass: DrizzleSourceLogoStore },
    { provide: SanctionsFeed, useClass: HttpSanctionsFeed },
    { provide: SanctionsStore, useClass: DrizzleSanctionsStore },
    { provide: ForecastStore, useClass: DrizzleForecastStore },
    SyncWorldBankHandler,
    SyncWorldBankPipelineHandler,
    SyncListingHandlers,
    SyncAiibHandler,
    BackfillSliceHandler,
    SyncProjectHandler,
    RefreshFxHandler,
    RefreshSourceLogosHandler,
    RefreshSanctionsHandler,
    CaptureEbrdFilesHandler,
    IngestProcessor,
    { provide: queueProcessorToken('ingest'), useExisting: IngestProcessor },
  ],
})
export class IngestModule {}
