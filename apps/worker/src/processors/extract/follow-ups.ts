import { ensureError, type JsonObject } from '@pintell/contracts';
import { Injectable } from '@nestjs/common';

import { ErrorReporter } from '../../infra/error-reporter.js';
import type { JobContext } from '../../runtime/handler.js';

/** One piece of work a finished job hands on. */
export interface FollowUpStep {
  readonly name: string;
  readonly run: () => Promise<object>;
}

/**
 * Queues follow-ups after the rows are written. A failed enqueue is logged
 * and reported but never fails the job: the paid work is already stored, a
 * retry would pay for it again, and the sweeps pick up what was not queued.
 */
@Injectable()
export class FollowUpQueue {
  constructor(private readonly reporter: ErrorReporter) {}

  async dispatch(steps: readonly FollowUpStep[], context: JobContext): Promise<JsonObject> {
    const queued: string[] = [];
    const failed: string[] = [];
    for (const step of steps) {
      try {
        await step.run();
        queued.push(step.name);
      } catch (caught) {
        const error = ensureError(caught);
        failed.push(step.name);
        context.log.error({ err: error, followUp: step.name }, 'follow-up could not be queued');
        this.reporter.captureError(error, { followUp: step.name, queue: context.queue });
      }
    }
    return { queued, failed };
  }
}
