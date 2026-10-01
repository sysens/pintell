'use client';

import { Skeleton } from '@pintell/ui';
import { useTranslations } from 'next-intl';

/** Stands in for the rich-text editor while its code loads and before it mounts. */
export function EditorLoading() {
  const t = useTranslations('consoleExpertForm.editor');
  return (
    <div role="status">
      <Skeleton className="h-36" />
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}
