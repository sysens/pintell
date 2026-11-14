import { createIfiClient, type IfiClient } from '@ifi/sdk';
import { FakeClock, MockIfiServer } from '@ifi/sdk/testing';

import type { FeatureFlags, WorkerSettings } from '../../../config/env.js';
import type { MirrorSettings } from '../../../config/mirror-settings.js';
import {
  FixedClock,
  MemoryLeaseStore,
  RecordingCacheTags,
  RecordingJobProducer,
  RecordingReporter,
  TEST_MIRROR,
  testSettings,
} from '../../../testing/fakes.js';
import { DocumentStore, type StoredDocument } from '../../harvest/document-store.js';
import { MirrorFollowUps } from '../follow-ups.js';
import { MirrorPullHandler } from '../mirror-pull.handler.js';
import { NOW } from './feed-samples.js';
import { MemoryMirrorStore } from './memory-store.js';

/** The harvest's store as the follow-ups use it: which open notices link a document. */
export class FakeDocumentStore extends DocumentStore {
  readonly linking = new Map<string, string[]>();

  load(): Promise<StoredDocument | null> {
    return Promise.resolve(null);
  }
  recordFailure(): Promise<void> {
    return Promise.resolve();
  }
  saveContent(): Promise<void> {
    return Promise.resolve();
  }
  markRejected(): Promise<void> {
    return Promise.resolve();
  }
  openNoticesLinking(documentId: string): Promise<string[]> {
    return Promise.resolve(this.linking.get(documentId) ?? []);
  }
  notify(): Promise<void> {
    return Promise.resolve();
  }
  linkedNotice(): Promise<string | null> {
    return Promise.resolve(null);
  }
}

export interface HandlerSetup {
  readonly server: MockIfiServer;
  readonly client: IfiClient;
  readonly store: MemoryMirrorStore;
  readonly jobs: RecordingJobProducer;
  readonly leases: MemoryLeaseStore;
  readonly reporter: RecordingReporter;
  readonly cache: RecordingCacheTags;
  readonly documents: FakeDocumentStore;
  readonly settings: WorkerSettings;
  readonly followUps: MirrorFollowUps;
  readonly handler: MirrorPullHandler;
}

/** A pull handler wired to the in-process aggregator and in-memory stores. */
export async function handlerSetup(
  mirror: Partial<MirrorSettings>,
  features: Partial<FeatureFlags> = {},
): Promise<HandlerSetup> {
  const server = await MockIfiServer.create({ clock: new FakeClock(NOW) });
  const client = createIfiClient(server.clientOptions(await server.registerClient()));
  const store = new MemoryMirrorStore();
  const jobs = new RecordingJobProducer();
  const leases = new MemoryLeaseStore();
  const reporter = new RecordingReporter();
  const documents = new FakeDocumentStore();
  const cache = new RecordingCacheTags();
  const clock = new FixedClock(NOW);
  const base = testSettings({ ...features, mirror: mirror.mode ?? 'off' });
  const settings: WorkerSettings = { ...base, mirror: { ...TEST_MIRROR, ...mirror } };
  const followUps = new MirrorFollowUps(
    store,
    jobs,
    clock,
    reporter,
    cache,
    settings,
    null,
    documents,
  );
  const handler = new MirrorPullHandler(client, store, followUps, leases, jobs, clock, settings);
  return {
    server,
    client,
    store,
    jobs,
    leases,
    reporter,
    cache,
    documents,
    settings,
    followUps,
    handler,
  };
}
