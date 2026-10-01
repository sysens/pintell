'use client';

import { ErrorState } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { useErrorText } from './use-feedback';

/** A failed query in place of its content, with the translated reason and a retry. */
export function QueryError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const t = useTranslations();
  const { message, reference } = useErrorText()(error);
  return (
    <ErrorState
      title={t('consoleLayout.failure.loadFailed')}
      description={
        <>
          {message}
          {reference === null ? null : (
            <span className="mt-1 block font-mono text-xs">{reference}</span>
          )}
        </>
      }
      retryLabel={t('common.action.retry')}
      onRetry={onRetry}
    />
  );
}
