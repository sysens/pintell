import type { QueueName } from './queues.js';

/** A scheduler whose job no longer exists. */
export interface RetiredScheduler {
  readonly id: string;
  readonly queue: QueueName;
}

/**
 * Schedulers of deleted jobs. The plan removes an entry of
 * `RECURRING_SCHEDULES` that is switched off, but a deleted entry's
 * registration would stay in Redis and keep queueing a job nothing handles;
 * the process that consumes the queue removes these at boot (removing one that
 * is not there is a no-op).
 */
export const RETIRED_SCHEDULERS: readonly RetiredScheduler[] = [
  // ECEPP section files of EBRD notices: the IFI Aggregator captures them since
  // 2026-12 and the mirror links them (docs/ECEPP-OPPORTUNITY.md).
  { id: 'capture-ebrd-files', queue: 'ingest' },
];
