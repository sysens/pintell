import { AGGREGATE_JOBS, isJobName } from '@pintell/jobs';

import type { FeatureFlags } from '../config/env.js';
import type { BoundHandler, QueueProcessor } from './handler.js';

/**
 * With Pintell's own aggregation off (`INGEST_ENABLED=false`, the mirror's
 * write mode), a job of `AGGREGATE_JOBS` that still arrives — queued by an
 * operator's console action, or left in Redis from before the switch — is
 * completed as skipped instead of run: it would write the rows the change feed
 * now owns. Its schedules are removed at boot (schedule-policy.ts).
 */
export function withIngestSwitch(
  processor: QueueProcessor,
  features: FeatureFlags,
): QueueProcessor {
  if (features.ingest) {
    return processor;
  }
  const handlers = new Map<string, BoundHandler>();
  for (const [name, handler] of processor.handlers) {
    const owned = isJobName(name) && AGGREGATE_JOBS.has(name);
    handlers.set(
      name,
      owned
        ? (_data, context) => {
            context.log.info('ingest is off (INGEST_ENABLED=false): job skipped');
            return Promise.resolve({ skipped: 'ingest_disabled' });
          }
        : handler,
    );
  }
  return { queue: processor.queue, handlers };
}
