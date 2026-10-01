import { ensureError } from '@pintell/contracts';
import * as Sentry from '@sentry/nextjs';
import { unstable_rethrow } from 'next/navigation';

/**
 * Records a failure the page recovered from by showing less (a stats strip
 * that says "unavailable" instead of numbers). The visitor sees the gap; this
 * makes sure operators see it too. A no-op when Sentry is not configured.
 */
export function reportDegradation(area: string, error: Error): void {
  Sentry.captureException(error, { level: 'warning', tags: { area } });
}

/**
 * Awaits a read that may fail without failing the page: the failure is
 * reported and `null` returned, so the caller renders its "unavailable" state.
 * Next.js control flow (redirects, not-found, dynamic bail-outs) passes through.
 */
export async function settle<T>(area: string, read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (caught) {
    unstable_rethrow(caught);
    reportDegradation(area, ensureError(caught));
    return null;
  }
}
