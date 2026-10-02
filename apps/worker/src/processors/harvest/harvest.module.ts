import { Injectable, Module } from '@nestjs/common';

import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
import { ArchiveMemberStore, DrizzleArchiveMemberStore } from './archive-members.js';
import { DiscoverLinksHandler } from './discover-links.handler.js';
import { DocumentStore, DrizzleDocumentStore } from './document-store.js';
import { FetchDocumentHandler } from './fetch-document.handler.js';
import { ArchiveReader } from './harvested-archive.js';
import { DrizzleLinkStore, LinkStore } from './link-store.js';
import { ProcessUploadHandler } from './process-upload.handler.js';

@Injectable()
export class HarvestProcessor implements QueueProcessor {
  readonly queue = 'harvest';
  readonly handlers: ReadonlyMap<string, BoundHandler>;

  constructor(
    discover: DiscoverLinksHandler,
    fetch: FetchDocumentHandler,
    upload: ProcessUploadHandler,
  ) {
    this.handlers = queueProcessor('harvest', {
      'discover-links': (payload, context) => discover.handle(payload, context),
      'fetch-document': (payload, context) => fetch.handle(payload, context),
      'process-upload': (payload, context) => upload.handle(payload, context),
    }).handlers;
  }
}

/** Document discovery, mirroring and upload processing (L-17..L-21). */
@Module({
  providers: [
    { provide: LinkStore, useClass: DrizzleLinkStore },
    { provide: DocumentStore, useClass: DrizzleDocumentStore },
    { provide: ArchiveMemberStore, useClass: DrizzleArchiveMemberStore },
    ArchiveReader,
    DiscoverLinksHandler,
    FetchDocumentHandler,
    ProcessUploadHandler,
    HarvestProcessor,
    { provide: queueProcessorToken('harvest'), useExisting: HarvestProcessor },
  ],
})
export class HarvestModule {}
