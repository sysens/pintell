import type { AnyJobPayload, QueueName } from '@pintell/jobs';
import { describe, expect, it } from 'vitest';

import { silentLogger, TEST_FEATURES } from '../testing/fakes.js';
import { settlesWithin } from './consumer.js';
import { HealthServer, livenessResponse } from './health-server.js';
import { planSchedules } from './schedule-policy.js';
import { applySchedulePlan, type SchedulerQueue } from './schedules.js';
import { runShutdown } from './shutdown.js';

describe('liveness', () => {
  it('answers 200 only while consuming, 503 while starting, degraded or draining', () => {
    expect(livenessResponse('ok', 'r1', ['ingest'])).toEqual({
      statusCode: 200,
      body: { status: 'ok', release: 'r1', queues: ['ingest'] },
    });
    for (const state of ['starting', 'degraded', 'shutting_down'] as const) {
      expect(livenessResponse(state, 'r1', ['ingest']).statusCode).toBe(503);
    }
  });

  it('serves GET /health/live on the loopback listener and 404 elsewhere', async () => {
    let state: 'ok' | 'shutting_down' = 'ok';
    const server = new HealthServer(0, () => livenessResponse(state, 'r9', ['notify']));
    await server.listen();
    const port = server.boundPort();
    try {
      const live = await fetch(`http://127.0.0.1:${port}/health/live`);
      expect(live.status).toBe(200);
      expect(live.headers.get('cache-control')).toBe('no-store');
      expect(await live.json()).toEqual({ status: 'ok', release: 'r9', queues: ['notify'] });
      state = 'shutting_down';
      expect((await fetch(`http://127.0.0.1:${port}/health/live`)).status).toBe(503);
      expect((await fetch(`http://127.0.0.1:${port}/metrics`)).status).toBe(404);
    } finally {
      await server.close();
    }
  });
});

describe('runShutdown', () => {
  it('runs every step in order and keeps going past a failure', async () => {
    const order: string[] = [];
    const step = (name: string, fail = false) => ({
      name,
      run: () => {
        order.push(name);
        return fail ? Promise.reject(new Error(`${name} failed`)) : Promise.resolve();
      },
    });
    const report = await runShutdown(
      [step('heartbeat'), step('workers'), step('redis', true), step('database')],
      silentLogger(),
    );
    expect(order).toEqual(['heartbeat', 'workers', 'redis', 'database']);
    expect(report).toEqual({ completed: ['heartbeat', 'workers', 'database'], failed: ['redis'] });
  });
});

describe('settlesWithin', () => {
  it('reports whether work finished before the deadline', async () => {
    const errors: Error[] = [];
    await expect(settlesWithin(Promise.resolve(), 50, (error) => errors.push(error))).resolves.toBe(
      true,
    );
    const never = new Promise<void>(() => undefined);
    await expect(settlesWithin(never, 10, (error) => errors.push(error))).resolves.toBe(false);
    await expect(
      settlesWithin(Promise.reject(new Error('close failed')), 50, (error) => errors.push(error)),
    ).resolves.toBe(true);
    expect(errors.map((error) => error.message)).toEqual(['close failed']);
  });
});

describe('applySchedulePlan', () => {
  class FakeQueue implements SchedulerQueue {
    readonly upserts: {
      id: string;
      pattern: string | undefined;
      name: string;
      data: AnyJobPayload;
    }[] = [];
    readonly removed: string[] = [];

    upsertJobScheduler(
      schedulerId: string,
      repeat: { pattern?: string },
      template: { name: string; data: AnyJobPayload },
    ): Promise<object> {
      this.upserts.push({
        id: schedulerId,
        pattern: repeat.pattern,
        name: template.name,
        data: template.data,
      });
      return Promise.resolve({});
    }

    removeJobScheduler(schedulerId: string): Promise<boolean> {
      this.removed.push(schedulerId);
      return Promise.resolve(true);
    }
  }

  it('upserts enabled schedulers with validated payloads and removes disabled and retired ones', async () => {
    const queues = new Map<QueueName, FakeQueue>();
    const queueFor = (queue: QueueName): FakeQueue => {
      const existing = queues.get(queue) ?? new FakeQueue();
      queues.set(queue, existing);
      return existing;
    };
    const plan = planSchedules(['notify', 'ingest'], { ...TEST_FEATURES, ebrdSync: false });
    const result = await applySchedulePlan(plan, queueFor, silentLogger());
    expect(result.removed).toEqual(['sync-ebrd', 'capture-ebrd-files']);
    const notify = queues.get('notify');
    expect(notify?.upserts.find((entry) => entry.id === 'saved-search-digest-weekly')).toEqual({
      id: 'saved-search-digest-weekly',
      pattern: '0 3 * * 1',
      name: 'saved-search-digest',
      data: { frequency: 'weekly' },
    });
    expect(queues.get('ingest')?.removed).toEqual(['sync-ebrd', 'capture-ebrd-files']);
  });

  it('registers the deployment cadence and batch size of a tuned schedule', async () => {
    const harvest = new FakeQueue();
    const plan = planSchedules(['harvest'], TEST_FEATURES);
    await applySchedulePlan(
      plan,
      () => harvest,
      silentLogger(),
      new Map([['discover-links', { pattern: '5,35 * * * *', sizes: { fetchLimit: 25 } }]]),
    );
    expect(harvest.upserts).toEqual([
      {
        id: 'discover-links',
        pattern: '5,35 * * * *',
        name: 'discover-links',
        data: { limit: 500, mode: 'all', fetchLimit: 25 },
      },
    ]);
  });
});
