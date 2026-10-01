import { Injectable } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';

/** What identifies a failed job in an error report. */
export interface JobFailureContext {
  readonly queue: string;
  readonly job: string;
  readonly jobId: string;
  readonly requestId: string;
  readonly attempt: number;
  /** True when BullMQ will not retry (unrecoverable error or last attempt). */
  readonly final: boolean;
}

/** Sends failures to the error tracker; a no-op when Sentry is not configured. */
export abstract class ErrorReporter {
  abstract captureJobFailure(error: Error, context: JobFailureContext): void;
  abstract captureError(error: Error, tags: Readonly<Record<string, string>>): void;
}

@Injectable()
export class SentryErrorReporter extends ErrorReporter {
  captureJobFailure(error: Error, context: JobFailureContext): void {
    Sentry.withScope((scope) => {
      // Tags are indexed (filterable by queue and job); the rest is context.
      scope.setTags({ queue: context.queue, job: context.job, final: String(context.final) });
      scope.setContext('job', {
        id: context.jobId,
        requestId: context.requestId,
        attempt: context.attempt,
      });
      Sentry.captureException(error);
    });
  }

  captureError(error: Error, tags: Readonly<Record<string, string>>): void {
    Sentry.withScope((scope) => {
      scope.setTags(tags);
      Sentry.captureException(error);
    });
  }
}
