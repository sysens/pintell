import type { JobAccepted, JsonObject } from '@pintell/contracts';
import type { EnqueuedJob } from '@pintell/jobs';

import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import type { AuditWriter } from './ingestion.service.js';

/**
 * The response and audit row of a manual trigger (L-45). Audited after the
 * enqueue, with the job ids: the log then names what was queued, and a
 * retried request is covered by deduplication, not doubled. Several jobs
 * (enrichment steps) share one response: their ids are joined.
 */
export async function acceptJobs(
  audit: AuditWriter,
  jobs: readonly EnqueuedJob[],
  actor: ConsoleActor,
  action: string,
  facts: JsonObject,
): Promise<JobAccepted> {
  const [first] = jobs;
  if (first === undefined) {
    throw new RangeError('An action queues at least one job');
  }
  await audit.record(
    auditEntry(actor, {
      action,
      targetType: 'job',
      targetId: first.id,
      metadata: {
        ...facts,
        queue: first.queue,
        jobs: jobs.map((job) => ({ id: job.id, name: job.name, deduplicated: job.deduplicated })),
      },
    }),
  );
  return { jobId: jobs.map((job) => job.id).join(','), queue: first.queue };
}
