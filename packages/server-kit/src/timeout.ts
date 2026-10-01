/** A piece of work did not finish within its time budget. */
export class TimeoutError extends Error {
  override readonly name = 'TimeoutError';

  constructor(
    readonly label: string,
    readonly timeoutMs: number,
  ) {
    super(`${label} timed out after ${timeoutMs} ms`);
  }
}

/**
 * Races `work` against a deadline. Pass a function to receive an AbortSignal
 * that fires at the deadline, so the underlying operation (fetch, gRPC call)
 * is cancelled instead of running on unobserved.
 */
export async function withTimeout<Result>(
  work: Promise<Result> | ((signal: AbortSignal) => Promise<Result>),
  timeoutMs: number,
  label: string,
): Promise<Result> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError(`${label}: timeout must be a positive number of milliseconds.`);
  }
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      const error = new TimeoutError(label, timeoutMs);
      controller.abort(error);
      reject(error);
    }, timeoutMs);
  });
  try {
    const pending = typeof work === 'function' ? work(controller.signal) : work;
    return await Promise.race([pending, deadline]);
  } finally {
    clearTimeout(timer);
  }
}
