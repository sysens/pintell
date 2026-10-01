import * as Sentry from '@sentry/nextjs';

import { getServerEnv } from './server-env';

/** Server-side error reporting; a no-op without a DSN (local development, CI). */
export function register(): void {
  const env = getServerEnv();
  if (env.sentryDsn === undefined) {
    return;
  }
  Sentry.init({
    dsn: env.sentryDsn,
    release: env.release,
    environment: env.sentryEnvironment,
    tracesSampleRate: env.tracesSampleRate,
  });
}

export const onRequestError = Sentry.captureRequestError;
