import * as Sentry from '@sentry/nextjs';

import { clientEnv } from '@/env/client';

// Browser error reporting. Off unless NEXT_PUBLIC_SENTRY_DSN is set at build time.
if (clientEnv.NEXT_PUBLIC_SENTRY_DSN !== undefined) {
  Sentry.init({
    dsn: clientEnv.NEXT_PUBLIC_SENTRY_DSN,
    environment: clientEnv.NEXT_PUBLIC_APP_ENV,
    tracesSampleRate: 0.1,
  });
}

/** Lets Sentry time client-side navigations. */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
