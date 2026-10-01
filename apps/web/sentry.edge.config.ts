import * as Sentry from '@sentry/nextjs';

// Edge runtime error reporting (none of this app's routes run on the edge
// today; kept so a future edge route is covered). Off without a DSN.
const dsn =
  (process.env.SENTRY_DSN ?? '').trim() || (process.env.NEXT_PUBLIC_SENTRY_DSN ?? '').trim();

if (dsn !== '') {
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_APP_ENV ?? 'development',
    release: process.env.RELEASE,
    tracesSampleRate: 0.1,
  });
}
