import {
  ensureError,
  healthReadySchema,
  type HealthStatus,
  type ServiceCheck,
} from '@pintell/contracts';
import { QUEUE_NAMES } from '@pintell/jobs';
import { withTimeout } from '@pintell/server-kit';
import { z } from 'zod';

/** Dependencies without which the API cannot serve a request. */
export const DEPENDENCIES = ['database', 'redis', 'permify'] as const;
export type Dependency = (typeof DEPENDENCIES)[number];

/** A dependency answered but is not usable (e.g. Permify without a schema). */
export class DependencyNotReady extends Error {
  override readonly name = 'DependencyNotReady';
}

/** What a worker writes to `pintell:worker:heartbeat:<instanceId>` every 10 s (30 s TTL). */
export const workerHeartbeatSchema = z.object({
  release: z.string().min(1).max(100),
  queues: z.array(z.string().min(1).max(64)).max(32),
  at: z.union([z.string(), z.number()]).optional(),
});
export type WorkerHeartbeat = z.infer<typeof workerHeartbeatSchema>;

/** Every worker process writes one key under this pattern (apps/worker/src/runtime/heartbeat.ts). */
export const HEARTBEAT_PATTERN = 'pintell:worker:heartbeat:*';
/**
 * The keyspace also holds BullMQ's retained jobs (up to 1000 completed and 2000 failed per queue), so
 * a fixed 20 rounds of COUNT 100 looked at only ~2000 keys and missed heartbeats that hashed later:
 * on 2026-11-14 the deploy verification saw no worker on `extract,index` while worker-ai was healthy,
 * and rolled the release back. SCAN never blocks Redis and both callers cache the answer; the round
 * cap only stops a runaway cursor (1000 x 1000 keys).
 */
export const HEARTBEAT_SCAN_COUNT = 1000;
export const HEARTBEAT_MAX_SCAN_ROUNDS = 1000;

/** The one Redis command the heartbeat scan needs; ioredis satisfies it. */
export interface HeartbeatScanner {
  scan(
    cursor: string,
    match: 'MATCH',
    pattern: string,
    count: 'COUNT',
    size: number,
  ): Promise<[cursor: string, keys: string[]]>;
}

/** All heartbeat keys: SCAN to the end of the cursor (never KEYS), duplicates dropped (SCAN may repeat). */
export async function scanHeartbeatKeys(redis: HeartbeatScanner): Promise<string[]> {
  const keys = new Set<string>();
  let cursor = '0';
  for (let round = 0; round < HEARTBEAT_MAX_SCAN_ROUNDS; round += 1) {
    const [next, batch] = await redis.scan(
      cursor,
      'MATCH',
      HEARTBEAT_PATTERN,
      'COUNT',
      HEARTBEAT_SCAN_COUNT,
    );
    for (const key of batch) {
      keys.add(key);
    }
    cursor = next;
    if (cursor === '0') {
      break;
    }
  }
  return [...keys];
}

/**
 * `GET /v1/health/ready`: the contracts shape plus the live workers' releases and
 * how many queues none of them consumes. The endpoint is public, so queue names
 * stay internal (the console's system screen lists them per queue).
 */
export const readinessSchema = healthReadySchema.extend({
  workers: z.array(workerHeartbeatSchema.pick({ release: true })),
  queuesWithoutWorker: z.number().int().nonnegative(),
});
export type Readiness = z.infer<typeof readinessSchema>;

export type Probe = (signal: AbortSignal) => Promise<void>;

/**
 * Runs one probe under a deadline. The `detail` of a failure is our own wording
 * (timeout, `DependencyNotReady`) or the error class, never a driver's message:
 * connection strings and hostnames end up in those.
 */
export async function runProbe(
  probe: Probe,
  timeoutMs: number,
  clock: () => number = performance.now.bind(performance),
): Promise<ServiceCheck> {
  const started = clock();
  const deadline = { reached: false };
  try {
    await withTimeout(
      (signal) => {
        // Registered before the probe's own listeners, so a probe that rejects as
        // soon as it is cancelled is still reported as a timeout.
        signal.addEventListener('abort', () => (deadline.reached = true), { once: true });
        return probe(signal);
      },
      timeoutMs,
      'readiness probe',
    );
    return { ok: true, latencyMs: Math.round(clock() - started), detail: null };
  } catch (caught) {
    const error = ensureError(caught);
    let detail = error.name;
    if (deadline.reached) {
      detail = `timed out after ${timeoutMs} ms`;
    } else if (error instanceof DependencyNotReady) {
      detail = error.message;
    }
    return { ok: false, latencyMs: null, detail };
  }
}

/**
 * `down` when any dependency failed (the orchestrator stops routing here), `degraded`
 * when the API itself is fine but no worker is alive (queued work will not run),
 * otherwise `ok`.
 */
export function aggregateReadiness(
  checks: Readonly<Record<Dependency, ServiceCheck>>,
  workers: readonly WorkerHeartbeat[],
  version: string,
): Readiness {
  let status: HealthStatus = 'ok';
  if (DEPENDENCIES.some((name) => !checks[name].ok)) {
    status = 'down';
  } else if (workers.length === 0) {
    status = 'degraded';
  }
  return {
    status,
    version,
    checks: { database: checks.database, redis: checks.redis, permify: checks.permify },
    workers: workers.map(({ release }) => ({ release })),
    queuesWithoutWorker: QUEUE_NAMES.filter(
      (queue) => !workers.some((worker) => worker.queues.includes(queue)),
    ).length,
  };
}
