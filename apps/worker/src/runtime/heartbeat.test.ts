import { describe, expect, it } from 'vitest';

import { silentLogger } from '../testing/fakes.js';
import {
  HEARTBEAT_TTL_MS,
  type HeartbeatStore,
  HeartbeatWriter,
  heartbeatKey,
  heartbeatSchema,
  workerInstanceId,
} from './heartbeat.js';

class FakeStore implements HeartbeatStore {
  readonly writes: { key: string; value: string; mode: string; ttlMs: number }[] = [];
  readonly deleted: string[] = [];
  failing = false;

  set(key: string, value: string, mode: 'PX', ttlMs: number): Promise<'OK' | null> {
    if (this.failing) {
      return Promise.reject(new Error('redis down'));
    }
    this.writes.push({ key, value, mode, ttlMs });
    return Promise.resolve('OK');
  }

  del(key: string): Promise<number> {
    this.deleted.push(key);
    return Promise.resolve(1);
  }
}

function writer(store: FakeStore): HeartbeatWriter {
  return new HeartbeatWriter({
    store,
    logger: silentLogger(),
    instanceId: 'worker-host:4242',
    release: 'abc123',
    queues: ['ingest', 'notify'],
    now: () => new Date('2026-09-24T10:00:00.000Z'),
    intervalMs: 60_000,
  });
}

describe('heartbeat', () => {
  it('keys the heartbeat by host and pid under the contract prefix', () => {
    expect(workerInstanceId('worker-host', 4242)).toBe('worker-host:4242');
    expect(heartbeatKey('worker-host:4242')).toBe('pintell:worker:heartbeat:worker-host:4242');
  });

  it('writes { release, queues, at } with a 30 s TTL', async () => {
    const store = new FakeStore();
    const heartbeat = writer(store);
    await heartbeat.start();
    await heartbeat.stop();
    expect(store.writes).toHaveLength(1);
    const [write] = store.writes;
    expect(write?.key).toBe('pintell:worker:heartbeat:worker-host:4242');
    expect(write?.mode).toBe('PX');
    expect(write?.ttlMs).toBe(HEARTBEAT_TTL_MS);
    expect(HEARTBEAT_TTL_MS).toBe(30_000);
    expect(heartbeatSchema.parse(JSON.parse(write?.value ?? '{}'))).toEqual({
      release: 'abc123',
      queues: ['ingest', 'notify'],
      at: '2026-09-24T10:00:00.000Z',
    });
  });

  it('removes its key on stop, so the API stops listing the process at once', async () => {
    const store = new FakeStore();
    const heartbeat = writer(store);
    await heartbeat.start();
    await heartbeat.stop();
    expect(store.deleted).toEqual(['pintell:worker:heartbeat:worker-host:4242']);
  });

  it('logs a failed write instead of throwing; the key expiring is the signal', async () => {
    const store = new FakeStore();
    store.failing = true;
    const heartbeat = writer(store);
    await expect(heartbeat.beat()).resolves.toBe(false);
    store.failing = false;
    await expect(heartbeat.beat()).resolves.toBe(true);
  });
});
