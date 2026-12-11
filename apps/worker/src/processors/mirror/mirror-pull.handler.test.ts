import { IfiApiError, IfiNetworkError } from '@ifi/sdk';
import { sampleProject } from '@ifi/sdk/testing';
import { describe, expect, it } from 'vitest';

import { testContext } from '../../testing/fakes.js';
import { documentState, notice, NOTICE_ID, TOR_ID } from './__fixtures__/feed-samples.js';
import { handlerSetup } from './__fixtures__/handler-setup.js';
import { PULL_LEASE, withoutUpstream } from './mirror-pull.handler.js';

const context = testContext({ queue: 'mirror', name: 'mirror-pull' });
const PULL = { trigger: 'schedule', reseed: false } as const;

describe('MirrorPullHandler', () => {
  it('does nothing while the mirror is off', async () => {
    const { handler, store } = await handlerSetup({ mode: 'off' });
    await expect(handler.handle(PULL, context)).resolves.toEqual({ skipped: 'mirror_off' });
    expect(store.data.runs).toEqual([]);
  });

  it('runs one pull at a time across replicas', async () => {
    const { handler, leases } = await handlerSetup({ mode: 'shadow' });
    await leases.acquire(PULL_LEASE.key);
    await expect(handler.handle(PULL, context)).resolves.toEqual({ skipped: 'pull_in_progress' });
  });

  it('records the run for the console', async () => {
    const { handler, store } = await handlerSetup({ mode: 'shadow' });
    const result = await handler.handle(PULL, context);
    expect(result).toMatchObject({ mode: 'shadow', status: 'caught_up', continued: false });
    expect(store.data.runs).toEqual([
      expect.objectContaining({ status: 'caught_up', error: null, events: 0 }),
    ]);
  });

  it('hands a pull its budget cut short over to a continuation, once the lease is free', async () => {
    const { handler, jobs, leases } = await handlerSetup({ mode: 'shadow', runBudgetMs: 0 });
    const result = await handler.handle(PULL, context);
    expect(result).toMatchObject({ status: 'partial', continued: true });
    expect(jobs.calls).toEqual([
      expect.objectContaining({
        queue: 'mirror',
        name: 'mirror-pull',
        inputs: [{ trigger: 'continuation' }],
      }),
    ]);
    expect(leases.holders.size).toBe(0);
  });

  it('records a failure an operator can act on, and fails the job', async () => {
    const { handler, store, server } = await handlerSetup({ mode: 'shadow' });
    server.failNext({ path: '/v1/changes/head', status: 403 });
    await expect(handler.handle(PULL, context)).rejects.toThrow();
    expect(store.data.runs).toEqual([
      expect.objectContaining({
        status: 'failed',
        error: expect.stringMatching(/^upstream answered 403/) as string,
      }),
    ]);
  });

  it('plans follow-ups where the ingest did, without the aggregator-owned ones', async () => {
    const { handler, server, store, jobs, cache } = await handlerSetup(
      { mode: 'write' },
      { harvest: true, ingest: false },
    );
    await handler.handle(PULL, context);
    store.focus.add(TOR_ID);
    server.addChanges(
      { entity: 'notice', id: NOTICE_ID, op: 'upsert', data: notice() },
      { entity: 'document', id: TOR_ID, op: 'upsert', data: documentState() },
      { entity: 'sanction', id: '0199f3c2-0000-7000-8000-0000000000aa', op: 'delete' },
    );
    jobs.calls.length = 0;
    await handler.handle(PULL, context);
    const queued = jobs.calls.map((call) => call.name);
    expect(queued).toEqual(
      expect.arrayContaining([
        'saved-search-digest',
        'extract-notice',
        'mirror-document-bytes',
        'screen-organizations',
      ]),
    );
    expect(cache.bumped).toEqual(['tenders']);
    expect(queued).not.toContain('discover-links');
    expect(queued).not.toContain('parse-awards');
    expect(queued).not.toContain('merge-companies');
    expect(jobs.calls.find((call) => call.name === 'mirror-document-bytes')?.inputs).toEqual([
      { documentId: TOR_ID, reason: 'eager' },
    ]);
  });

  it('runs the radar of a project the feed wrote, when a live World Bank notice names it', async () => {
    const { handler, server, jobs } = await handlerSetup({ mode: 'write' }, { ingest: false });
    await handler.handle(PULL, context);
    server.addChanges({
      entity: 'notice',
      id: NOTICE_ID,
      op: 'upsert',
      data: notice({ projectId: 'P123456' }),
    });
    await handler.handle(PULL, context);
    // A new project (or new documents such as an ISR) arrives without any notice changing.
    server.addChanges(
      { entity: 'project', id: 'P123456', op: 'upsert', data: sampleProject({ id: 'P123456' }) },
      { entity: 'project', id: 'P999999', op: 'upsert', data: sampleProject({ id: 'P999999' }) },
    );
    jobs.calls.length = 0;
    await handler.handle(PULL, context);
    expect(jobs.named('radar-project')).toEqual([
      expect.objectContaining({
        queue: 'enrich',
        inputs: [{ projectId: 'P123456', refresh: false }],
      }),
    ]);
  });

  it('rebuilds the company firms when an award changed', async () => {
    const { handler, server, jobs } = await handlerSetup({ mode: 'write' }, { ingest: false });
    await handler.handle(PULL, context);
    server.addChanges({ entity: 'award', id: NOTICE_ID, op: 'delete' });
    jobs.calls.length = 0;
    await handler.handle(PULL, context);
    expect(jobs.named('merge-companies')).toEqual([
      expect.objectContaining({ queue: 'maintenance', inputs: [{}] }),
    ]);
  });
});

describe('withoutUpstream', () => {
  const BASE = 'https://feed.example.com';

  it('keeps the upstream address and wording out of what BullMQ stores', () => {
    const refused = new IfiApiError({
      status: 403,
      type: `${BASE}/problems/client-suspended`,
      title: 'Forbidden',
      detail: 'suspended by the operator of feed.example.com',
    });
    const wrapped = withoutUpstream(refused, BASE);
    expect(wrapped.message).toBe('upstream answered 403 client-suspended');
    expect(wrapped.cause).toBe(refused);
    const down = new IfiNetworkError('GET /v1/changes failed after 4 attempt(s)', 4);
    expect(withoutUpstream(down, BASE).message).toBe('upstream unreachable after 4 attempts');
    const lookup = new Error('getaddrinfo ENOTFOUND feed.example.com');
    expect(withoutUpstream(lookup, BASE).message).toBe('Error: getaddrinfo ENOTFOUND [upstream]');
    const elsewhere = new TypeError('fetch http://10.0.0.5:8080/v1/changes failed');
    expect(withoutUpstream(elsewhere, BASE).message).toBe('TypeError: fetch [upstream] failed');
  });

  it('leaves every other error, and so its retry, as it is', () => {
    const local = new Error('commit failed');
    expect(withoutUpstream(local, BASE)).toBe(local);
  });
});
