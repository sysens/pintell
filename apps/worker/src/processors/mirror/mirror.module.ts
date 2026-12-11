import { ensureError } from '@pintell/contracts';
import { Inject, Injectable, Module } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import {
  type BoundHandler,
  type JobResult,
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
import { MirrorPullHandler, withoutUpstream } from './mirror-pull.handler.js';
import { MirrorStore } from './store.js';

/** A failed job's message reaches the console's queue screens: never the upstream's address. */
async function guarded(run: () => Promise<JobResult>, baseUrl?: string): Promise<JobResult> {
  try {
    return await run();
  } catch (caught) {
    throw withoutUpstream(ensureError(caught), baseUrl);
  }
}

@Injectable()
export class MirrorProcessor implements QueueProcessor {
  readonly queue = 'mirror';
  readonly handlers: ReadonlyMap<string, BoundHandler>;

  constructor(
    pull: MirrorPullHandler,
    bytes: MirrorDocumentBytesHandler,
    @Inject(WORKER_SETTINGS) settings: WorkerSettings,
  ) {
    const baseUrl = settings.mirror.connection?.baseUrl;
    this.handlers = queueProcessor('mirror', {
      'mirror-pull': (payload, context) => guarded(() => pull.handle(payload, context), baseUrl),
      'mirror-document-bytes': (payload, context) =>
        guarded(() => bytes.handle(payload, context), baseUrl),
    }).handlers;
  }
}

/**
 * The feed mirror (docs/MIRROR.md): the change-feed puller and the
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
