'use client';

import { useTranslations } from 'next-intl';

/**
 * An error message folded into a table cell: a keyboard-operable disclosure that expands
 * the full text in place, so long stack-like messages never widen the table.
 */
export function ErrorDetail({ message }: { message: string | null }) {
  const t = useTranslations('consoleLayout');
  if (message === null || message.trim() === '') {
    return <span className="text-muted-foreground">{t('value.empty')}</span>;
  }
  return (
    <details className="group max-w-md min-w-40">
      <summary className="text-destructive focus-visible:ring-ring cursor-pointer rounded-sm text-xs font-semibold outline-none focus-visible:ring-2">
        {t('list.showError')}
      </summary>
      <pre className="bg-muted mt-1.5 max-h-56 overflow-auto rounded-md p-2 font-mono text-xs break-words whitespace-pre-wrap">
        {message}
      </pre>
    </details>
  );
}
