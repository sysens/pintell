'use client';

import type { DocumentState } from '@pintell/contracts';
import { Button, cn } from '@pintell/ui';
import { ExternalLinkIcon, FileTextIcon, LockIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { isUsableDocument, UNREADABLE_STATUSES } from '@/lib/compliance/document-state';
import { useOpenDocument } from '@/lib/compliance/use-open-document';
import { formatNumber } from '@/lib/format/numbers';

/** The name a document is shown under: its file name, its address, else its kind. */
export function useDocumentName(): (document: DocumentState) => string {
  const enums = useTranslations('enums');
  return (document) => document.filename ?? document.url ?? enums(`documentKind.${document.kind}`);
}

/** One held document: its name, where it came from, where it stands, and a way to open it. */
export function HeldDocumentRow({ document }: { document: DocumentState }) {
  const t = useTranslations('webCompliance.documents');
  const readFrom = useTranslations('webCompliance.readFrom');
  const enums = useTranslations('enums');
  const locale = useLocale();
  const open = useOpenDocument();
  const name = useDocumentName()(document);
  const usable = isUsableDocument(document);
  const state =
    document.stage === 'ready'
      ? document.status === 'no_text'
        ? enums(`noTextReason.${document.noTextReason ?? 'unreadable'}`)
        : document.textChars === null
          ? enums('documentStage.ready')
          : t('chars', { chars: formatNumber(document.textChars, locale) })
      : UNREADABLE_STATUSES.has(document.status)
        ? enums(`documentStatus.${document.status}`)
        : enums(`documentStage.${document.stage}`);
  return (
    <li className="flex items-start gap-2 text-xs">
      {document.origin === 'uploaded' ? (
        <LockIcon aria-hidden="true" className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
      ) : (
        <FileTextIcon
          aria-hidden="true"
          className="text-muted-foreground mt-0.5 size-3.5 shrink-0"
        />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold" title={name}>
          {name}
        </span>
        <span className={cn(usable ? 'text-muted-foreground' : 'text-destructive')}>
          {enums(`documentOrigin.${document.origin}`)} · {state}
        </span>
      </span>
      {document.stage === 'ready' && usable ? (
        <Button
          variant="link"
          size="sm"
          className="h-auto shrink-0 p-0 text-xs"
          aria-label={readFrom('open', { name })}
          onClick={() => {
            open(document.id);
          }}
        >
          {t('open')}
          <ExternalLinkIcon aria-hidden="true" className="size-3" />
        </Button>
      ) : null}
    </li>
  );
}
