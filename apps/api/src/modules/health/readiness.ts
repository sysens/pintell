import {
  ensureError,
  healthReadySchema,
  type HealthStatus,
  type ServiceCheck,
} from '@pintell/contracts';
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

/** `GET /v1/health/ready`: the contracts shape plus the live workers. */
export const readinessSchema = healthReadySchema.extend({
  workers: z.array(workerHeartbeatSchema.pick({ release: true, queues: true })),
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
    workers: workers.map(({ release, queues }) => ({ release, queues: [...queues] })),
  };
}
