import { Injectable, Module } from '@nestjs/common';

import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
import { DocumentStore, DrizzleDocumentStore } from '../harvest/document-store.js';
import {
  DocumentBytesStore,
  DrizzleDocumentBytesStore,
  MirrorDocumentBytesHandler,
} from './document-bytes.handler.js';
import { DrizzleMirrorStore } from './drizzle-store.js';
import { MirrorFollowUps } from './follow-ups.js';
import { ifiClientProvider } from './ifi-client.js';
import { MirrorPullHandler } from './mirror-pull.handler.js';
import { MirrorStore } from './store.js';

@Injectable()
export class MirrorProcessor implements QueueProcessor {
  readonly queue = 'mirror';
  readonly handlers: ReadonlyMap<string, BoundHandler>;

  constructor(pull: MirrorPullHandler, bytes: MirrorDocumentBytesHandler) {
    this.handlers = queueProcessor('mirror', {
      'mirror-pull': (payload, context) => pull.handle(payload, context),
      'mirror-document-bytes': (payload, context) => bytes.handle(payload, context),
    }).handlers;
  }
}

/**
 * The IFI Aggregator mirror (docs/MIRROR.md): the change-feed puller and the
 * document-bytes copier. Loaded only by a process consuming `mirror`, so the
 * aggregator client exists only there.
 */
@Module({
  providers: [
    ifiClientProvider,
    { provide: MirrorStore, useClass: DrizzleMirrorStore },
    { provide: DocumentStore, useClass: DrizzleDocumentStore },
    { provide: DocumentBytesStore, useClass: DrizzleDocumentBytesStore },
    MirrorFollowUps,
    MirrorPullHandler,
    MirrorDocumentBytesHandler,
    MirrorProcessor,
    { provide: queueProcessorToken('mirror'), useExisting: MirrorProcessor },
  ],
})
export class MirrorModule {}
