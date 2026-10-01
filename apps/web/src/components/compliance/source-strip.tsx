'use client';

import { cn } from '@pintell/ui';
import { FilesIcon, FileTextIcon, TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { isReadDocument } from '@/lib/compliance/document-state';
import { useTenderDocuments } from '@/lib/compliance/queries';
import { useOpenDocument } from '@/lib/compliance/use-open-document';

import { useDocumentName } from './held-document-row';

/**
 * What the requirements were read from, in one line above them (legacy
 * `SourceStrip`): each held document opens in a new tab, and the absence of
 * the Terms of Reference is stated rather than left to be inferred — it is
 * the one fact that most changes how much weight the list deserves.
 */
export function SourceStrip({ tenderId }: { tenderId: string }) {
  const t = useTranslations('webCompliance.readFrom');
  const enums = useTranslations('enums');
  const documents = useTenderDocuments(tenderId);
  const open = useOpenDocument();
  const nameOf = useDocumentName();
  if (documents.data === undefined) {
    return null;
  }
  const held = [...documents.data.mirrored, ...documents.data.uploads].filter(isReadDocument);
  const hasTor = held.some((document) => document.kind === 'tor');
  return (
    <section
      aria-label={t('label')}
      className={cn(
        'flex flex-col gap-2 rounded-xl border px-3 py-2.5 text-xs shadow-xs',
        hasTor ? 'bg-card' : 'border-warning/30 bg-warning/5',
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-heading flex items-center gap-1.5 font-semibold">
          <FilesIcon aria-hidden="true" className="text-muted-foreground size-4" />
          {t('label')}
        </span>
        {held.length === 0 ? (
          <span className="text-muted-foreground">{t('noneHeld')}</span>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {held.map((document) => {
              const name = nameOf(document);
              return (
                <li key={document.id}>
                  <button
                    type="button"
                    title={name}
                    aria-label={t('open', { name })}
                    onClick={() => {
                      open(document.id);
                    }}
                    className="bg-background text-link hover:bg-accent focus-visible:ring-ring inline-flex h-7 items-center gap-1.5 rounded-md border px-2 font-semibold transition-colors duration-150 outline-none focus-visible:ring-2 max-sm:h-11"
                  >
                    <FileTextIcon aria-hidden="true" className="size-3.5" />
                    {enums(`documentKind.${document.kind}`)}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {hasTor ? null : (
        <p className="text-warning-foreground flex items-start gap-1.5 font-semibold">
          <TriangleAlertIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          {t('noTor')}
        </p>
      )}
    </section>
  );
}
