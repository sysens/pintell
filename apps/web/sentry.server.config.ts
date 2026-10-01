import * as Sentry from '@sentry/nextjs';

// Server-side error reporting (Node runtime). Off unless a DSN is configured;
// SENTRY_DSN is the runtime value, NEXT_PUBLIC_SENTRY_DSN the build-time one.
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
