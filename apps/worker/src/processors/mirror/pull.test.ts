import { createIfiClient } from '@ifi/sdk';
import { FakeClock, MockIfiServer, sampleAward, sampleProject } from '@ifi/sdk/testing';
import { describe, expect, it } from 'vitest';

import { silentLogger } from '../../testing/fakes.js';
import type { ApplyOutcome } from './apply-batch.js';
import {
  documentState,
  notice,
  noticeDocument,
  NOTICE_ID,
  NOW,
  storedNotice,
  TOR_ID,
} from './__fixtures__/feed-samples.js';
import { MemoryMirrorStore } from './__fixtures__/memory-store.js';
import { pull } from './pull.js';
import type { PullDeps } from './pull-deps.js';

interface Setup {
  readonly server: MockIfiServer;
  readonly store: MemoryMirrorStore;
  readonly clock: FakeClock;
  readonly written: ApplyOutcome[];
  readonly deps: (mode: 'shadow' | 'write', overrides?: Partial<PullDeps['limits']>) => PullDeps;
}

async function setup(): Promise<Setup> {
  const clock = new FakeClock(NOW);
  const server = await MockIfiServer.create({ clock });
  const client = createIfiClient(server.clientOptions(await server.registerClient()));
  const store = new MemoryMirrorStore();
  const written: ApplyOutcome[] = [];
  return {
    server,
    store,
    clock,
    written,
    deps: (mode, overrides = {}) => ({
      client,
      store,
      now: () => new Date(clock.now()),
      limits: {
        mode,
        batchLimit: 2,
        seedPageLimit: 2,
        deadline: clock.now() + 60_000,
        seedSince: null,
        ...overrides,
      },
      afterWrite: (outcome) => {
        written.push(outcome);
        return Promise.resolve();
      },
      log: silentLogger(),
      signal: new AbortController().signal,
    }),
  };
}

const NO_RESEED = { reseed: false, since: null } as const;

describe('pull in shadow mode', () => {
  it('starts at the feed head and never writes a mirrored table', async () => {
    const { server, store, deps } = await setup();
    server.addChanges({ entity: 'notice', id: 'OLD', op: 'delete' });
    const report = await pull(deps('shadow'), NO_RESEED);
    expect(report).toMatchObject({ status: 'caught_up', appliedSeq: '1', events: 0 });
    expect(store.data.state).toMatchObject({ cursorMode: 'shadow', seededAt: NOW });
    expect(store.data.notices.size).toBe(0);
  });

  it('records what the feed and the local rows disagree on, and clears it once they agree', async () => {
    const { server, store, deps } = await setup();
    store.data.notices.set(NOTICE_ID, storedNotice());
    store.data.notices.set('GONE', storedNotice({ id: 'GONE' }));
    await pull(deps('shadow'), NO_RESEED);
    server.addChanges(
      {
        entity: 'notice',
        id: NOTICE_ID,
        op: 'upsert',
        data: notice({ title: 'Renamed', documents: [] }),
      },
      { entity: 'notice', id: 'GONE', op: 'delete' },
      {
        entity: 'fx_rate',
        id: 'EUR:2026-10-24',
        op: 'upsert',
        data: {
          currency: 'EUR',
          date: '2026-10-24',
          unitsPerUsd: '0.92',
          source: 'ecb',
          updatedAt: NOW.toISOString(),
        },
      },
    );
    const report = await pull(deps('shadow'), NO_RESEED);
    expect(report).toMatchObject({ status: 'caught_up', pages: 2, events: 3, compared: 3 });
    expect([...store.data.discrepancies.keys()].sort()).toEqual([
      'fx_rate|EUR:2026-10-24|missing_locally',
      'notice|GONE|present_locally',
      `notice|${NOTICE_ID}|title`,
    ]);
    expect(store.data.notices.get(NOTICE_ID)?.title).toBe(
      'Consulting services for road maintenance',
    );
    expect(store.data.state).toMatchObject({ appliedSeq: '3', caughtUpAt: NOW });

    server.addChanges({
      entity: 'notice',
      id: NOTICE_ID,
      op: 'upsert',
      data: notice({ documents: [] }),
    });
    await pull(deps('shadow'), NO_RESEED);
    expect(store.data.discrepancies.has(`notice|${NOTICE_ID}|title`)).toBe(false);
  });

  it('starts again at the head after a 410 and notes the gap', async () => {
    const { server, store, deps } = await setup();
    await pull(deps('shadow'), NO_RESEED);
    server.addChanges(
      { entity: 'notice', id: 'A', op: 'delete' },
      { entity: 'notice', id: 'B', op: 'delete' },
    );
    server.retainChangesFrom(2);
    const report = await pull(deps('shadow'), NO_RESEED);
    expect(report).toMatchObject({ gone: true, status: 'partial', appliedSeq: '2' });
    expect(store.data.discrepancies.has('feed|cursor|gap')).toBe(true);
  });
});

describe('pull in write mode', () => {
  it('seeds from the lists, fetches document texts, then follows the feed from the head it took first', async () => {
    const { server, store, deps, written } = await setup();
    const text = documentState().text;
    server.data.notices.push(notice());
    server.data.documents.push({
      metadata: documentState(),
      ...(text === null ? {} : { text: { documentId: TOR_ID, ...text } }),
    });
    server.data.projects.push(sampleProject());
    server.data.awards.push(sampleAward({ id: NOTICE_ID, noticeId: NOTICE_ID }));
    server.data.fxRates.push({
      currency: 'EUR',
      date: '2026-10-24',
      unitsPerUsd: '0.92',
      source: 'ecb',
      updatedAt: NOW.toISOString(),
    });
    server.addChanges({ entity: 'notice', id: 'BEFORE', op: 'delete' });
    const report = await pull(deps('write'), NO_RESEED);
    expect(report).toMatchObject({ status: 'caught_up', seeding: null, appliedSeq: '1' });
    expect(store.data.state).toMatchObject({ cursorMode: 'write', seed: null, seededAt: NOW });
    expect(store.data.notices.has(NOTICE_ID)).toBe(true);
    expect(store.data.texts.get(TOR_ID)?.text).toBe('Hello world');
    expect(store.data.links.get(NOTICE_ID)?.map((link) => link.documentId)).toEqual([TOR_ID]);
    expect(store.data.projects.get('P123456')).toMatchObject({ name: 'Regional Roads Project' });
    expect(store.data.awards.has(NOTICE_ID)).toBe(true);
    expect(store.data.fxRates.has('EUR:2026-10-24')).toBe(true);
    expect(written.flatMap((outcome) => outcome.created.map((item) => item.id))).toEqual([
      NOTICE_ID,
    ]);

    server.addChanges({
      entity: 'notice',
      id: NOTICE_ID,
      op: 'upsert',
      data: notice({ title: 'Renamed' }),
    });
    await pull(deps('write'), NO_RESEED);
    expect(store.data.notices.get(NOTICE_ID)?.title).toBe('Renamed');
    expect(store.data.state.appliedSeq).toBe('2');
  });

  it('resumes a seed the budget cut short, from the stored list cursor', async () => {
    const { server, store, deps, clock } = await setup();
    for (const id of ['OP1', 'OP2', 'OP3']) {
      server.data.notices.push(notice({ id, documents: [] }));
    }
    // Each page takes "time": the budget runs out after the first one.
    const slow = deps('write', { deadline: clock.now() + 5 });
    const first = await pull(
      {
        ...slow,
        afterWrite: () => {
          clock.advance(10);
          return Promise.resolve();
        },
      },
      NO_RESEED,
    );
    expect(first).toMatchObject({ status: 'partial', seeding: 'notices', pages: 1 });
    expect(store.data.state.seed?.listCursor).not.toBeNull();
    expect([...store.data.notices.keys()].sort()).toEqual(['OP1', 'OP2']);
    const second = await pull(deps('write'), NO_RESEED);
    expect(second.status).toBe('caught_up');
    expect([...store.data.notices.keys()].sort()).toEqual(['OP1', 'OP2', 'OP3']);
  });

  it('re-seeds from the last time it was in sync after a 410', async () => {
    const { server, store, deps } = await setup();
    await pull(deps('write'), NO_RESEED);
    server.addChanges(
      { entity: 'notice', id: 'A', op: 'delete' },
      { entity: 'notice', id: 'B', op: 'delete' },
    );
    server.retainChangesFrom(2);
    const report = await pull(deps('write'), NO_RESEED);
    expect(report.gone).toBe(true);
    expect(store.data.state.seed).toMatchObject({
      phase: 'notices',
      since: new Date(NOW.getTime() - 60 * 60_000),
      headSeq: '2',
    });
  });

  it('records a feed event the SDK left out and moves past it, applying the rest', async () => {
    const { server, store, deps } = await setup();
    await pull(deps('write'), NO_RESEED);
    server.addChanges(
      {
        entity: 'notice',
        id: 'BROKEN',
        op: 'upsert',
        data: { id: 'BROKEN', title: 'Only a title' },
      },
      { entity: 'notice', id: NOTICE_ID, op: 'upsert', data: notice({ documents: [] }) },
      {
        entity: 'notice',
        id: 'NEWER',
        op: 'upsert',
        data: { ...notice({ id: 'NEWER' }), source: 'imf' },
      },
    );
    const report = await pull(deps('write'), NO_RESEED);
    expect(report).toMatchObject({ status: 'caught_up', appliedSeq: '3' });
    expect(store.data.notices.has(NOTICE_ID)).toBe(true);
    expect(store.data.notices.has('BROKEN')).toBe(false);
    expect(store.data.discrepancies.get('notice|BROKEN|invalid_state')).toMatchObject({
      seq: '1',
      feed: expect.stringMatching(/^invalid_shape: /) as string,
    });
    expect(store.data.discrepancies.get('notice|NEWER|invalid_state')).toMatchObject({
      seq: '3',
      feed: 'unknown_value: source: invalid_value',
    });
  });

  it('seeds past list items and details holding values this SDK does not know, reporting each', async () => {
    const { server, store, deps } = await setup();
    const annex = { ...noticeDocument(), kind: 'annex' as 'tor' };
    server.data.notices.push(
      notice({ id: 'OP1', documents: [] }),
      { ...notice({ id: 'OP2', documents: [] }), source: 'imf' as 'worldbank' },
      notice({ id: 'OP3', documents: [annex] }),
    );
    const report = await pull(deps('write'), NO_RESEED);
    expect(report).toMatchObject({ status: 'caught_up', seeding: null });
    expect([...store.data.notices.keys()]).toEqual(['OP1']);
    expect(store.data.discrepancies.get('notice|OP2|invalid_state')?.feed).toBe(
      'unknown_value: source: invalid_value',
    );
    expect(store.data.discrepancies.get('notice|OP3|invalid_state')?.feed).toBe(
      'unknown_value: documents.0.kind: invalid_value',
    );
  });

  it('keeps the cursor where it was when a batch does not commit', async () => {
    const { server, store, deps } = await setup();
    await pull(deps('write'), NO_RESEED);
    const before = store.data.state;
    server.addChanges({
      entity: 'notice',
      id: NOTICE_ID,
      op: 'upsert',
      data: notice({ documents: [] }),
    });
    store.failNextCommit = true;
    await expect(pull(deps('write'), NO_RESEED)).rejects.toThrow('commit failed');
    expect(store.data.state).toEqual(before);
    expect(store.data.notices.size).toBe(0);
  });
});
