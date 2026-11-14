import type { DefaultJobOptions } from 'bullmq';
import { z } from 'zod';

/**
 * The BullMQ queues (docs/ARCHITECTURE.md, "Queues"). A worker process
 * consumes the subset named in `WORKER_QUEUES`, so heavy queues scale on their
 * own replicas.
 */
export const QUEUE_NAMES = [
  'ingest',
  'harvest',
  'extract',
  'index',
  'enrich',
  'notify',
  'maintenance',
  'mirror',
] as const;
export const queueNameSchema = z.enum(QUEUE_NAMES);
export type QueueName = z.infer<typeof queueNameSchema>;

/**
 * Redis key prefix shared by every producer and consumer. A producer and a
 * worker that disagree on it talk to different queues and nothing fails
 * loudly, so it is fixed here rather than configured per app.
 */
export const QUEUE_PREFIX = 'pintell';

const SECOND = 1;
const MINUTE_MS = 60_000;
const DAY = 24 * 60 * 60 * SECOND;

/**
 * Finished jobs are evidence for the operator console (queue depth, recent
 * failures), not an archive: completed jobs are kept a day, failed ones two
 * weeks so a failure over a long weekend is still inspectable. Both are
 * capped by count too: Redis runs `noeviction`, so a failure storm (an
 * upstream down for a day, a bad deploy) kept by age alone would fill it
 * and stop every queue. The newest 2 000 failures per queue are plenty to
 * group by reason (docs/RUNBOOK.md, "Failed jobs").
 */
const KEEP_COMPLETED = { age: DAY, count: 1000 } as const;
const KEEP_FAILED = { age: 14 * DAY, count: 2000 } as const;

/** Jitter spreads retries of a burst that failed together (an upstream outage) over time. */
const BACKOFF_JITTER = 0.2;

export interface QueuePolicy {
  /** Jobs one worker process runs at once on this queue. */
  readonly concurrency: number;
  readonly defaultJobOptions: DefaultJobOptions;
}

function retrying(attempts: number, firstDelayMs: number): DefaultJobOptions {
  return {
    attempts,
    backoff: { type: 'exponential', delay: firstDelayMs, jitter: BACKOFF_JITTER },
    removeOnComplete: KEEP_COMPLETED,
    removeOnFail: KEEP_FAILED,
  };
}

/**
 * Concurrency and retry policy per queue.
 *
 * - `ingest` talks to public open-data services and is deliberately gentle:
 *   one job at a time, retried after two minutes (the legacy sync's delay).
 * - `extract` and `enrich` spend model tokens; a failed paid call is retried
 *   late and rarely, never in a tight loop.
 * - `enrich` and `maintenance` hold periodic sweeps: the next scheduled run
 *   is the retry, so a failure is recorded once instead of repeated.
 * - `notify` retries a minute, two, four later: a Telegram or e-mail outage is
 *   minutes long and a late operator notice is still useful.
 * - `mirror` follows the IFI Aggregator's change feed one pull at a time; a
 *   pull is retried by the next schedule tick or webhook, a document copy a
 *   minute later (the SDK already retried the transient failures inside it).
 */
export const QUEUE_POLICIES: Readonly<Record<QueueName, QueuePolicy>> = {
  ingest: { concurrency: 1, defaultJobOptions: retrying(3, 2 * MINUTE_MS) },
  harvest: { concurrency: 4, defaultJobOptions: retrying(4, MINUTE_MS) },
  extract: { concurrency: 2, defaultJobOptions: retrying(2, 5 * MINUTE_MS) },
  index: { concurrency: 2, defaultJobOptions: retrying(3, MINUTE_MS) },
  enrich: { concurrency: 1, defaultJobOptions: retrying(1, 5 * MINUTE_MS) },
  notify: { concurrency: 5, defaultJobOptions: retrying(4, MINUTE_MS) },
  maintenance: { concurrency: 1, defaultJobOptions: retrying(1, 5 * MINUTE_MS) },
  mirror: { concurrency: 1, defaultJobOptions: retrying(3, MINUTE_MS) },
};

/**
 * Options for registering a queue with a producer (`new Queue(name, …)` or
 * Nest's `BullModule.registerQueue({ name, ...queueOptions(name) })`).
 */
export function queueOptions(queue: QueueName): {
  prefix: string;
  defaultJobOptions: DefaultJobOptions;
} {
  return { prefix: QUEUE_PREFIX, defaultJobOptions: QUEUE_POLICIES[queue].defaultJobOptions };
}

/** Options for a worker consuming `queue` (merge with the connection). */
export function workerOptions(queue: QueueName): { prefix: string; concurrency: number } {
  return { prefix: QUEUE_PREFIX, concurrency: QUEUE_POLICIES[queue].concurrency };
}
