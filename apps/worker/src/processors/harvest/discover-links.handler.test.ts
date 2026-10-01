import { describe, expect, it } from 'vitest';

import { workerTunables } from '../../config/tunables.js';
import {
  FixedClock,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import { DiscoverLinksHandler } from './discover-links.handler.js';
import type { LinkRegistration } from './document-links.js';
import { LinkStore, type ProjectLink, type ProjectLinkScope } from './link-store.js';

class MemoryLinks extends LinkStore {
  readonly registered: { links: readonly LinkRegistration[]; noticeId: string | null }[] = [];
  readonly scopes: ProjectLinkScope[] = [];
  dueLimit: number | null = null;
  stored = 0;

  openNoticeBodies(): Promise<{ readonly id: string; readonly bodyHtml: string }[]> {
    return Promise.resolve([
      { id: 'OP1', bodyHtml: '<p>ToR: <a href="https://borrower.test/tor.pdf">download</a></p>' },
    ]);
  }

  register(links: readonly LinkRegistration[], noticeId: string | null): Promise<number> {
    this.registered.push({ links, noticeId });
    return Promise.resolve(links.length);
  }

  unregisteredProjectLinks(_limit: number, scope: ProjectLinkScope): Promise<ProjectLink[]> {
    this.scopes.push(scope);
    return Promise.resolve([]);
  }

  storedBytes(): Promise<number> {
    return Promise.resolve(this.stored);
  }

  dueDocuments(limit: number): Promise<{ readonly id: string; readonly url: string }[]> {
    this.dueLimit = limit;
    return Promise.resolve([
      { id: 'doc-1', url: 'https://borrower.test/a.pdf' },
      { id: 'doc-2', url: 'https://borrower.test/b.pdf' },
      { id: 'doc-3', url: 'https://other.test/c.pdf' },
    ]);
  }
}

function setup(harvest = true, perHostDelayMs?: number, storageMaxGb?: number) {
  const store = new MemoryLinks();
  const jobs = new RecordingJobProducer();
  const tunables = workerTunables({
    HARVEST_PER_HOST_DELAY_MS: perHostDelayMs,
    DOCUMENT_STORAGE_MAX_GB: storageMaxGb,
  });
  const handler = new DiscoverLinksHandler(
    store,
    jobs,
    new FixedClock(new Date('2026-09-24T08:00:00.000Z')),
    testSettings({ harvest }, tunables),
  );
  return { store, jobs, handler };
}

const base = { limit: 500, fetchLimit: 100 } as const;

describe('DiscoverLinksHandler', () => {
  it('registers links, then queues due fetches spaced per host', async () => {
    const { store, jobs, handler } = setup();
    const result = await handler.handle({ ...base, mode: 'all' }, testContext());
    expect(result).toMatchObject({ mode: 'all', noticesScanned: 1, fetchesQueued: 3 });
    expect(store.registered[0]?.noticeId).toBe('OP1');
    expect(jobs.calls.map((call) => [call.inputs.length, call.options.delayMs])).toEqual([
      [2, undefined],
      [1, 1500],
    ]);
  });

  it('only registers in discover mode and only fetches in fetch mode', async () => {
    const discover = setup();
    const found = await discover.handler.handle({ ...base, mode: 'discover' }, testContext());
    expect(found).toMatchObject({ linksFound: 1, fetchesQueued: 0 });
    expect(discover.jobs.calls).toEqual([]);

    const fetch = setup();
    const fetched = await fetch.handler.handle(
      { ...base, mode: 'fetch', fetchLimit: 25 },
      testContext(),
    );
    expect(fetched).toEqual({
      mode: 'fetch',
      harvestEnabled: true,
      storageFull: false,
      storedBytes: 0,
      fetchesQueued: 3,
    });
    expect(fetch.store.registered).toEqual([]);
    expect(fetch.store.dueLimit).toBe(25);
  });

  it('registers but never requests a document with the harvest switched off', async () => {
    const { jobs, handler } = setup(false);
    const result = await handler.handle({ ...base, mode: 'all' }, testContext());
    expect(result).toMatchObject({ harvestEnabled: false, fetchesQueued: 0, linksFound: 1 });
    expect(jobs.calls).toEqual([]);
  });

  it('asks for the ESRS alone unless project documents are switched on', async () => {
    const { store, handler } = setup();
    await handler.handle({ ...base, mode: 'discover' }, testContext());
    expect(store.scopes[0]).toMatchObject({ projectDocuments: false });
  });

  it('fetches nothing new once stored documents pass DOCUMENT_STORAGE_MAX_GB', async () => {
    const { store, jobs, handler } = setup(true, undefined, 2);
    store.stored = 2 * 1024 ** 3;
    const result = await handler.handle({ ...base, mode: 'all' }, testContext());
    expect(result).toMatchObject({ storageFull: true, fetchesQueued: 0, linksFound: 1 });
    expect(jobs.calls).toEqual([]);
    expect(store.dueLimit).toBeNull();
  });

  it('spaces fetches by the configured per-host delay', async () => {
    const { jobs, handler } = setup(true, 3000);
    await handler.handle({ ...base, mode: 'fetch' }, testContext());
    expect(jobs.calls.map((call) => call.options.delayMs)).toEqual([undefined, 3000]);
  });
});
