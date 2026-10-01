'use client';

import { Alert, AlertDescription, AlertTitle } from '@pintell/ui';
import { TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { formatTime } from '@/lib/format/format';

import { useErrorText } from './use-feedback';

/**
 * A background refresh failed while older data is still on screen: say so, and how old
 * the figures are, instead of silently showing them as current.
 */
export function StaleDataNotice({ error, updatedAt }: { error: Error; updatedAt: number }) {
  const t = useTranslations('consoleLayout.refresh');
  const { message, reference } = useErrorText()(error);
  return (
    <Alert variant="warning" role="status">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertTitle>{t('failed', { time: formatTime(updatedAt, true) })}</AlertTitle>
      <AlertDescription>
        {message}
        {reference === null ? null : ` ${reference}`}
      </AlertDescription>
    </Alert>
  );
}
