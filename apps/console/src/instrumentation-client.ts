import * as Sentry from '@sentry/nextjs';

import { publicEnv } from './env';

// Browser error reporting; a no-op without a DSN. The release is injected at build time
// from SENTRY_RELEASE by withSentryConfig.
if (publicEnv.sentryDsn !== undefined) {
  Sentry.init({
    dsn: publicEnv.sentryDsn,
    environment: publicEnv.appEnv,
    tracesSampleRate: 0.1,
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
