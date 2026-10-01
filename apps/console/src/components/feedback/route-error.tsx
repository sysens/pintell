'use client';

import { ErrorState } from '@pintell/ui';
import * as Sentry from '@sentry/nextjs';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

/**
 * Fallback of a route segment's error boundary. The error is reported to Sentry; the page
 * shows the digest, which matches the server log line, since production hides the message.
 */
export function RouteError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations();
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <ErrorState
      title={t('consoleLayout.error.title')}
      description={
        <>
          {t('consoleLayout.error.body')}
          {error.digest === undefined ? null : (
            <span className="mt-1 block font-mono text-xs">
              {t('consoleLayout.error.digest', { digest: error.digest })}
            </span>
          )}
        </>
      }
      retryLabel={t('common.action.retry')}
      onRetry={retry}
    />
  );
}
