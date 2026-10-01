import * as Sentry from '@sentry/nextjs';

/** Loads the Sentry SDK for the runtime that is starting (a no-op without a DSN). */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('../sentry.server.config');
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('../sentry.edge.config');
  }
}

/** Reports errors thrown while rendering Server Components, route handlers and actions. */
export const onRequestError = Sentry.captureRequestError;
