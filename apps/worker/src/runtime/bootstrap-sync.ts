import { ensureError } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { notices } from '@pintell/db/schema';
import type { EnqueuedJob, QueueName } from '@pintell/jobs';
import type { Logger } from '@pintell/server-kit';

import type { FeatureFlags } from '../config/env.js';
import type { JobProducer } from '../infra/job-producer.js';
import type { LeaseStore } from '../infra/lease.js';

/**
 * Held, never released: for an hour no other replica or restart queues the
 * first sync again. A first sync that failed leaves the mirror empty, so the
 * next boot after the hour tries once more.
 */
export const BOOTSTRAP_LEASE = { key: 'bootstrap-sync', ttlMs: 60 * 60_000 } as const;

export type BootstrapOutcome =
  | { readonly status: 'disabled' | 'not_ingest_consumer' | 'not_empty' | 'claimed_elsewhere' }
  | { readonly status: 'queued'; readonly jobs: readonly EnqueuedJob[] };

export interface BootstrapSyncDeps {
  readonly features: FeatureFlags;
  readonly queues: readonly QueueName[];
  readonly mirrorIsEmpty: () => Promise<boolean>;
  readonly lease: Pick<LeaseStore, 'acquire'>;
  readonly jobs: Pick<JobProducer, 'enqueue'>;
}

/** One probe row: an empty table answers without a scan. */
export async function mirrorIsEmpty(db: Database): Promise<boolean> {
  const [row] = await db.select({ id: notices.id }).from(notices).limit(1);
  return row === undefined;
}

/**
 * The first sync on an empty database (legacy `bootstrap_sync.py` behind
 * `INITIAL_SYNC_ENABLED`): without it a fresh deployment shows nothing until
 * the first schedule tick, up to an hour for ADB and EBRD. Only a process
 * consuming `ingest` does it, once per lease, and job deduplication covers a
 * replica that raced past the lease check with an identical job still waiting.
 */
export async function bootstrapSync(deps: BootstrapSyncDeps): Promise<BootstrapOutcome> {
  const { features } = deps;
  // With the old ingest off (the mirror's write mode) the feed fills the database.
  if (!features.initialSync || !features.ingest) {
    return { status: 'disabled' };
  }
  if (!deps.queues.includes('ingest')) {
    return { status: 'not_ingest_consumer' };
  }
  if (!(await deps.mirrorIsEmpty())) {
    return { status: 'not_empty' };
  }
  if ((await deps.lease.acquire(BOOTSTRAP_LEASE.key, BOOTSTRAP_LEASE.ttlMs)) === null) {
    return { status: 'claimed_elsewhere' };
  }
  const jobs = [
    await deps.jobs.enqueue('ingest', 'sync-worldbank', { trigger: 'startup' }),
    ...(features.adbSync
      ? [await deps.jobs.enqueue('ingest', 'sync-adb', { trigger: 'startup' })]
      : []),
    ...(features.ebrdSync
      ? [await deps.jobs.enqueue('ingest', 'sync-ebrd', { trigger: 'startup' })]
      : []),
    ...(features.aiibSync
      ? [await deps.jobs.enqueue('ingest', 'sync-aiib', { trigger: 'startup' })]
      : []),
  ];
  return { status: 'queued', jobs };
}

/**
 * Runs the bootstrap without letting it stop the boot: the schedule's first
 * tick is the fallback, and the failure is logged with its cause.
 */
export async function runBootstrapSync(deps: BootstrapSyncDeps, logger: Logger): Promise<void> {
  try {
    const outcome = await bootstrapSync(deps);
    if (outcome.status === 'queued') {
      logger.info(
        { jobs: outcome.jobs.map((job) => ({ id: job.id, name: job.name })) },
        'empty mirror: first sync queued',
      );
    } else {
      logger.debug({ status: outcome.status }, 'no startup sync');
    }
  } catch (caught) {
    logger.warn(
      { err: ensureError(caught) },
      'startup sync not queued; the first schedule tick will run it',
    );
  }
}
