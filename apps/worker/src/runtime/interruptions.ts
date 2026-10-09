/**
 * The reason the consumer aborts running handlers with once the drain
 * deadline passed. A handler tells it apart from BullMQ cancelling its job:
 * work cut off by a deploy is the process's doing, never the job's.
 */
export class WorkerShutdownError extends Error {
  override readonly name = 'WorkerShutdownError';
}

/** Whether `signal` fired because this worker is shutting down. */
export function abortedByShutdown(signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true && signal.reason instanceof WorkerShutdownError;
}

/**
 * Thrown by a handler whose work cannot run yet (another job holds what it
 * needs). The runner moves the job back to the delayed set: no attempt is
 * spent, no failure is reported, and BullMQ's deduplication keeps holding.
 */
export class DeferJob extends Error {
  override readonly name = 'DeferJob';

  constructor(
    readonly delayMs: number,
    reason: string,
  ) {
    super(reason);
  }
}
