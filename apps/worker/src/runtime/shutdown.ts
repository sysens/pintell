import { ensureError } from '@pintell/contracts';
import type { Logger } from '@pintell/server-kit';

/** One step of the shutdown sequence. */
export interface ShutdownStep {
  readonly name: string;
  readonly run: () => Promise<void>;
}

export interface ShutdownReport {
  readonly completed: readonly string[];
  readonly failed: readonly string[];
}

/**
 * Runs the steps in order, each to completion, and never stops at a failure:
 * a Redis connection that will not close must not keep the pool open or the
 * Sentry buffer unflushed. The order is the contract — workers stop taking
 * jobs before anything they write through is closed.
 */
export async function runShutdown(
  steps: readonly ShutdownStep[],
  logger: Logger,
): Promise<ShutdownReport> {
  const completed: string[] = [];
  const failed: string[] = [];
  for (const step of steps) {
    try {
      await step.run();
      completed.push(step.name);
    } catch (caught) {
      failed.push(step.name);
      logger.error({ err: ensureError(caught), step: step.name }, 'shutdown step failed');
    }
  }
  return { completed, failed };
}
