import type { BulkJobOptions, JobsOptions, Queue } from 'bullmq';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { ZodError } from 'zod';

import { type AddedJob, bindQueue, enqueue, enqueueMany, type QueueLike } from './producer.js';
import { QUEUE_POLICIES } from './queues.js';
import type { AnyJobPayload } from './types.js';

interface Call {
  name: string;
  data: AnyJobPayload;
  opts: JobsOptions | undefined;
}

/** Records adds; answers with an existing id for deduplication ids it has already seen. */
function fakeQueue(name: string): QueueLike & { calls: Call[] } {
  const calls: Call[] = [];
  const seen = new Map<string, string>();
  const add = (jobName: string, data: AnyJobPayload, opts?: JobsOptions): AddedJob => {
    calls.push({ name: jobName, data, opts });
    const dedupeId = opts?.deduplication?.id;
    const existing = dedupeId === undefined ? undefined : seen.get(dedupeId);
    if (existing !== undefined) {
      return { id: existing };
    }
    if (dedupeId !== undefined && opts?.jobId !== undefined) {
      seen.set(dedupeId, opts.jobId);
    }
    return { id: opts?.jobId };
  };
  return {
    name,
    calls,
    add: (jobName, data, opts) => Promise.resolve(add(jobName, data, opts)),
    addBulk: (jobs: { name: string; data: AnyJobPayload; opts?: BulkJobOptions }[]) =>
      Promise.resolve(jobs.map((job) => add(job.name, job.data, job.opts))),
  };
}

describe('bindQueue', () => {
  it('refuses to bind a queue under another name', () => {
    expect(() => bindQueue(fakeQueue('extract'), 'index')).toThrow(/cannot be bound/);
  });

  it('accepts the BullMQ Queue class structurally', () => {
    expectTypeOf<Queue>().toExtend<QueueLike>();
  });
});

describe('enqueue', () => {
  it('adds the parsed payload with queue policy, overrides and a deduplication id', async () => {
    const queue = fakeQueue('extract');
    const extract = bindQueue(queue, 'extract');

    const job = await enqueue(extract, 'extract-notice', {
      noticeId: 'OP1',
      layers: ['L2', 'L1'],
      reason: 'new_notice',
    });

    expect(job).toMatchObject({ queue: 'extract', name: 'extract-notice', deduplicated: false });
    const call = queue.calls[0];
    expect(call?.data).toEqual({
      noticeId: 'OP1',
      layers: ['L1', 'L2'],
      force: false,
      reason: 'new_notice',
    });
    expect(call?.opts).toMatchObject({
      attempts: QUEUE_POLICIES.extract.defaultJobOptions.attempts,
      removeOnComplete: { age: 86_400, count: 1000 },
      removeOnFail: { age: 14 * 86_400, count: 2000 },
      deduplication: { id: 'extract-notice:OP1:L1-L2:normal' },
    });
    expect(call?.opts?.jobId).toBe(job.id);
  });

  it('applies per-job overrides on top of the queue policy', async () => {
    const queue = fakeQueue('ingest');
    await enqueue(bindQueue(queue, 'ingest'), 'backfill-slice', {});
    expect(queue.calls[0]?.opts?.attempts).toBe(1);
    expect(queue.calls[0]?.opts?.backoff).toEqual(QUEUE_POLICIES.ingest.defaultJobOptions.backoff);
  });

  it('carries the request id, delay and priority', async () => {
    const queue = fakeQueue('notify');
    await enqueue(
      bindQueue(queue, 'notify'),
      'operator-new-organization',
      { organizationId: 'org_1' },
      { requestId: 'req-9', delayMs: 5000, priority: 2 },
    );
    expect(queue.calls[0]?.data).toEqual({ organizationId: 'org_1', requestId: 'req-9' });
    expect(queue.calls[0]?.opts).toMatchObject({ delay: 5000, priority: 2 });
  });

  it('reports a deduplicated add and can skip deduplication', async () => {
    const queue = fakeQueue('index');
    const index = bindQueue(queue, 'index');
    const first = await enqueue(index, 'index-notice', { noticeId: 'n1' });
    const second = await enqueue(index, 'index-notice', { noticeId: 'n1' });
    expect(second).toMatchObject({ id: first.id, deduplicated: true });

    const forced = await enqueue(index, 'index-notice', { noticeId: 'n1' }, { deduplicate: false });
    expect(forced.deduplicated).toBe(false);
    expect(queue.calls[2]?.opts?.deduplication).toBeUndefined();
  });

  it('throws on an invalid payload without touching the queue', async () => {
    const queue = fakeQueue('harvest');
    await expect(
      enqueue(bindQueue(queue, 'harvest'), 'fetch-document', { documentId: '' }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(queue.calls).toHaveLength(0);
  });

  it('fails loudly when the queue returns no id', async () => {
    const queue: QueueLike = {
      name: 'maintenance',
      add: () => Promise.resolve({}),
      addBulk: () => Promise.resolve([]),
    };
    await expect(
      enqueue(bindQueue(queue, 'maintenance'), 'expire-answer-cache', {}),
    ).rejects.toThrow(/returned no id/);
  });

  it('only accepts jobs that belong to the bound queue', () => {
    const extract = bindQueue(fakeQueue('extract'), 'extract');
    // @ts-expect-error -- index-notice runs on the index queue, not on extract.
    void enqueue(extract, 'index-notice', { noticeId: 'n1' }).catch(() => undefined);
    // @ts-expect-error -- extract-notice requires layers and a reason.
    void enqueue(extract, 'extract-notice', { noticeId: 'n1' }).catch(() => undefined);
  });
});

describe('enqueueMany', () => {
  it('adds a homogeneous batch in one call and settles every job', async () => {
    const queue = fakeQueue('harvest');
    const jobs = await enqueueMany(bindQueue(queue, 'harvest'), 'fetch-document', [
      { documentId: 'd1' },
      { documentId: 'd2' },
    ]);
    expect(jobs.map((job) => job.name)).toEqual(['fetch-document', 'fetch-document']);
    expect(queue.calls.map((call) => call.opts?.deduplication?.id)).toEqual([
      'fetch-document:d1',
      'fetch-document:d2',
    ]);
  });

  it('does nothing for an empty batch', async () => {
    const queue = fakeQueue('harvest');
    await expect(enqueueMany(bindQueue(queue, 'harvest'), 'fetch-document', [])).resolves.toEqual(
      [],
    );
    expect(queue.calls).toHaveLength(0);
  });

  it('fails loudly when the queue acknowledges fewer jobs', async () => {
    const queue: QueueLike = {
      name: 'harvest',
      add: () => Promise.resolve({ id: 'x' }),
      addBulk: () => Promise.resolve([]),
    };
    await expect(
      enqueueMany(bindQueue(queue, 'harvest'), 'fetch-document', [{ documentId: 'd1' }]),
    ).rejects.toThrow(/fewer jobs/);
  });
});
