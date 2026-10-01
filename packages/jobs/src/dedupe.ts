import { JOB_DEFINITIONS, type JobName, type JobPayload } from './types.js';

/**
 * Deterministic identity of a unit of work, e.g.
 * `extract-notice:OP00312345:L1-L2-L3:normal`.
 *
 * Used as BullMQ's `deduplication.id`, not as the job id: a custom job id
 * stays taken while the finished job is retained (a day, see QUEUE_POLICIES),
 * so the same work could not be queued again until it aged out. Deduplication
 * only holds while the job waits or runs, which is exactly "do not queue the
 * same work twice". Parts are URI-encoded so an upstream id containing `:`
 * cannot make two different requests collide.
 */
export function deduplicationId<Name extends JobName>(
  name: Name,
  payload: JobPayload<Name>,
): string {
  const parts = JOB_DEFINITIONS[name].dedupe(payload);
  return [name, ...parts.map((part) => encodeURIComponent(part))].join(':');
}
