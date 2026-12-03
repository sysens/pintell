import { ensureError } from '@pintell/contracts';
import type { EnqueuedJob, QueueName } from '@pintell/jobs';
import type { Logger } from '@pintell/server-kit';

import type { FeatureFlags } from '../config/env.js';
import type { JobProducer } from '../infra/job-producer.js';
import type { LeaseStore } from '../infra/lease.js';

/**
 * Held, never released: one sweep per rules version for twelve hours, however many
 * replicas start or restart. If rows are still stale after that (a project whose
 * run failed), the next boot queues one more; the daily sweep runs regardless.
 */
export const RADAR_RULES_LEASE_TTL_MS = 12 * 60 * 60_000;

export function radarRulesLeaseKey(rulesVersion: number): string {
  return `radar-rules-sweep:v${String(rulesVersion)}`;
}

export type RadarRulesOutcome =
  | {
      readonly status: 'disabled' | 'not_enrich_consumer' | 'current' | 'claimed_elsewhere';
    }
  | { readonly status: 'queued'; readonly job: EnqueuedJob };

export interface RadarRulesSweepDeps {
  readonly features: Pick<FeatureFlags, 'radar' | 'schedules'>;
  readonly queues: readonly QueueName[];
  readonly rulesVersion: number;
  /** Whether any stored radar was computed under older rules (`hasStaleRadars`). */
  readonly hasStaleRadars: () => Promise<boolean>;
  readonly lease: Pick<LeaseStore, 'acquire'>;
  readonly jobs: Pick<JobProducer, 'enqueue'>;
}

/**
 * After a release that raised `RADAR_RULES_VERSION`, every stored radar reads
 * "pending" (docs/RADAR.md) until it is computed again; the daily sweep alone
 * would leave tenders unchecked for up to a day. So the process consuming
 * `enrich`, with the radar and schedules on, queues one sweep at boot when any
 * row is older than these rules. A replica that raced past the lease meets the
 * sweep's own deduplication.
 */
export async function radarRulesSweep(deps: RadarRulesSweepDeps): Promise<RadarRulesOutcome> {
  if (!deps.features.radar || !deps.features.schedules) {
    return { status: 'disabled' };
  }
  if (!deps.queues.includes('enrich')) {
    return { status: 'not_enrich_consumer' };
  }
  if (!(await deps.hasStaleRadars())) {
    return { status: 'current' };
  }
  const key = radarRulesLeaseKey(deps.rulesVersion);
  if ((await deps.lease.acquire(key, RADAR_RULES_LEASE_TTL_MS)) === null) {
    return { status: 'claimed_elsewhere' };
  }
  const job = await deps.jobs.enqueue('enrich', 'radar-sweep', {});
  return { status: 'queued', job };
}

/**
 * Runs the check without letting it stop the boot: the daily sweep is the
 * fallback, and a failure is logged with its cause.
 */
export async function runRadarRulesSweep(deps: RadarRulesSweepDeps, logger: Logger): Promise<void> {
  try {
    const outcome = await radarRulesSweep(deps);
    if (outcome.status === 'queued') {
      logger.info(
        { rulesVersion: deps.rulesVersion, job: { id: outcome.job.id, name: outcome.job.name } },
        'radar rules changed: sweep queued',
      );
    } else {
      logger.debug({ status: outcome.status }, 'no radar rules sweep');
    }
  } catch (caught) {
    logger.warn(
      { err: ensureError(caught) },
      'radar rules sweep not queued; the daily sweep will recompute',
    );
  }
}
