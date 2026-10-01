'use client';

import { useTranslations } from 'next-intl';

/**
 * What a sync run went through that was not an error: a portal session signed
 * in again or discarded, with the page the portal answered with.
 */
export function RunNotes({ notes }: { notes: readonly string[] }) {
  const t = useTranslations('consoleIngestion.syncRuns');
  if (notes.length === 0) {
    return null;
  }
  return (
    <details className="group max-w-md min-w-40">
      <summary className="text-muted-foreground focus-visible:ring-ring cursor-pointer rounded-sm text-xs font-semibold outline-none focus-visible:ring-2">
        {t('notes', { count: notes.length })}
      </summary>
      <ul className="bg-muted mt-1.5 max-h-56 space-y-1 overflow-auto rounded-md p-2 font-mono text-xs break-words whitespace-pre-wrap">
        {notes.map((note, index) => (
          <li key={`${String(index)}:${note}`}>{note}</li>
        ))}
      </ul>
    </details>
  );
}
