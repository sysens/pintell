import { setTimeout as sleep } from 'node:timers/promises';

/**
 * Why a failed job may keep its slot for a while.
 *
 * While the database is unreachable the driver rejects a query at once
 * (postgres.js 4; version 3 kept it waiting for a connection). A job that
 * fails in a millisecond frees its slot for the next one, so a worker would
 * turn its whole backlog into failed attempts during an outage: measured on a
 * `harvest` backlog with the database refusing connections, 20 000 jobs in
 * under 10 seconds, each with an error line, a Sentry event and an attempt
 * spent, against 16 jobs on version 3.
 *
 * So after a failure the runner asks the database a trivial question. If it
 * answers, the failure was the job's own and nothing waits. If it does not,
 * the slot stays taken until it does: at most one job per slot fails for an
 * outage, and the queue keeps the rest until there is a database to run them
 * against.
 */

/** A trivial query: resolves when the database answers, rejects when it does not. */
export type DatabasePing = () => Promise<void>;

export interface HoldPauses {
  /** The wait before the first check; each later one is twice as long. */
  readonly firstMs: number;
  /** The longest wait between two checks, which is also how late a slot may notice the recovery. */
  readonly longestMs: number;
}

export const DATABASE_HOLD_PAUSES: HoldPauses = { firstMs: 1000, longestMs: 30_000 };

export function databaseAnswers(ping: DatabasePing): Promise<boolean> {
  return ping().then(
    () => true,
    () => false,
  );
}

/**
 * Waits until the database answers, however long that takes. False only when
 * `signal` aborted first: the worker's drain deadline passed, or BullMQ
 * cancelled the job.
 */
export async function untilDatabaseAnswers(
  ping: DatabasePing,
  signal: AbortSignal,
  pauses: HoldPauses = DATABASE_HOLD_PAUSES,
): Promise<boolean> {
  for (let pauseMs = pauses.firstMs; ; pauseMs = Math.min(pauseMs * 2, pauses.longestMs)) {
    const aborted = await sleep(pauseMs, false, { signal }).catch(() => true);
    if (aborted) {
      return false;
    }
    if (await databaseAnswers(ping)) {
      return true;
    }
  }
}
