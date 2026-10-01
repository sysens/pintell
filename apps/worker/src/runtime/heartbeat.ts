import { hostname } from 'node:os';

import { ensureError } from '@pintell/contracts';
import { type QueueName, queueNameSchema } from '@pintell/jobs';
import type { Logger } from '@pintell/server-kit';
import { z } from 'zod';

/**
 * Runtime contract with the API (`/v1/health/ready` lists `workers` from these
 * keys): every worker process writes `pintell:worker:heartbeat:<instanceId>` =
 * `{ release, queues, at }` with a 30 s TTL, refreshed every 10 s. Three
 * missed beats and the key is gone, so the API never reports a dead worker as
 * alive for longer than the TTL.
 */
export const HEARTBEAT_TTL_MS = 30_000;
export const HEARTBEAT_INTERVAL_MS = 10_000;
export const HEARTBEAT_KEY_PREFIX = 'pintell:worker:heartbeat:';

/** The value's shape, exported so the API can parse it with the same schema. */
export const heartbeatSchema = z.object({
  release: z.string().min(1),
  queues: z.array(queueNameSchema),
  at: z.iso.datetime({ offset: true }),
});
export type Heartbeat = z.infer<typeof heartbeatSchema>;

/** Hostname plus pid: unique per process even when replicas share a host name. */
export function workerInstanceId(host: string = hostname(), pid: number = process.pid): string {
  return `${host}:${pid}`;
}

export function heartbeatKey(instanceId: string): string {
  return `${HEARTBEAT_KEY_PREFIX}${instanceId}`;
}

/** The Redis commands the heartbeat needs; ioredis satisfies it. */
export interface HeartbeatStore {
  set(key: string, value: string, mode: 'PX', ttlMs: number): Promise<'OK' | null>;
  del(key: string): Promise<number>;
}

export interface HeartbeatOptions {
  readonly store: HeartbeatStore;
  readonly logger: Logger;
  readonly instanceId: string;
  readonly release: string;
  readonly queues: readonly QueueName[];
  readonly now?: () => Date;
  readonly intervalMs?: number;
}

/**
 * Writes the heartbeat on an interval. A failed write is logged and retried on
 * the next tick rather than thrown: a Redis blip must not kill a worker whose
 * jobs are otherwise fine, and a lasting outage shows as the key expiring.
 */
export class HeartbeatWriter {
  readonly #key: string;
  readonly #now: () => Date;
  #timer: NodeJS.Timeout | null = null;

  constructor(private readonly options: HeartbeatOptions) {
    this.#key = heartbeatKey(options.instanceId);
    this.#now = options.now ?? (() => new Date());
  }

  get key(): string {
    return this.#key;
  }

  /** The value written on each beat. */
  payload(): Heartbeat {
    return {
      release: this.options.release,
      queues: [...this.options.queues],
      at: this.#now().toISOString(),
    };
  }

  /** Writes once now, then on every interval. */
  async start(): Promise<void> {
    await this.beat();
    this.#timer = setInterval(() => {
      void this.beat();
    }, this.options.intervalMs ?? HEARTBEAT_INTERVAL_MS);
    // The heartbeat alone must never keep a draining process alive.
    this.#timer.unref();
  }

  async beat(): Promise<boolean> {
    try {
      await this.options.store.set(
        this.#key,
        JSON.stringify(this.payload()),
        'PX',
        HEARTBEAT_TTL_MS,
      );
      return true;
    } catch (caught) {
      this.options.logger.warn({ err: ensureError(caught) }, 'heartbeat write failed');
      return false;
    }
  }

  /** Stops beating and removes the key, so the API stops listing this process at once. */
  async stop(): Promise<void> {
    if (this.#timer !== null) {
      clearInterval(this.#timer);
      this.#timer = null;
    }
    try {
      await this.options.store.del(this.#key);
    } catch (caught) {
      this.options.logger.warn({ err: ensureError(caught) }, 'heartbeat removal failed');
    }
  }
}
