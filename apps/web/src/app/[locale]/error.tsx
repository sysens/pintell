'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

import { ErrorPage } from '@/components/layout/error-page';

/**
 * Boundary for every page under a locale. Server errors arrive without their
 * message (Next.js strips it); `digest` is the key to the server log and Sentry,
 * so it is shown as the reference a user can quote to support.
 */
export default function LocaleError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return <ErrorPage digest={error.digest} retry={retry} />;
}
