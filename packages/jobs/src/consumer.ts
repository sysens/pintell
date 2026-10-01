import { UnrecoverableError } from 'bullmq';

import { JOB_DEFINITIONS, type JobName, type JobPayload, type RawJobData } from './types.js';

/**
 * A job whose data does not match its schema. Extends BullMQ's
 * `UnrecoverableError`, so the worker fails the job at once: retrying a
 * malformed payload only repeats the failure `attempts` times.
 */
export class JobPayloadError extends UnrecoverableError {
  override readonly name = 'JobPayloadError';

  constructor(
    readonly jobName: string,
    readonly issues: readonly string[],
  ) {
    super(`Invalid payload for job "${jobName}": ${issues.join('; ')}`);
  }
}

/**
 * Parses and normalises a job's data on the consumer side. Producers already
 * validate, but the data crossed Redis and may come from an older or newer
 * release of the producer — so the consumer trusts nothing.
 */
export function parseJobPayload<Name extends JobName>(
  name: Name,
  data: RawJobData,
): JobPayload<Name> {
  const result = JOB_DEFINITIONS[name].payload.safeParse(data);
  if (!result.success) {
    throw new JobPayloadError(
      name,
      result.error.issues.map(
        (issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`,
      ),
    );
  }
  return result.data;
}
