import type { DocumentState } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { FileTextIcon, LockIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { isUsableDocument, UNREADABLE_STATUSES } from '@/lib/compliance/document-state';

import { OpenDocumentButton } from './open-document-button';

/**
 * `section — file` when the source names the section a file sits in (an ECEPP
 * tender's "4. Eligibility and Qualification Criteria"), else the file or URL.
 */
export function documentName(document: DocumentState): string | null {
  const { title, filename } = document;
  if (title !== null && filename !== null) {
    return title.includes(filename) ? title : `${title} — ${filename}`;
  }
  return title ?? filename ?? document.url;
}

/**
 * One held document on the opportunity page, drawn on the server: its name,
 * format, where it came from and, when it cannot be read, why — and a way to
 * open it. Only the open button runs in the browser.
 */
export function DocumentRow({ document }: { document: DocumentState }) {
  const t = useTranslations('webCompliance.documents');
  const readFrom = useTranslations('webCompliance.readFrom');
  const enums = useTranslations('enums');
  const name = documentName(document) ?? enums(`documentKind.${document.kind}`);
  const usable = isUsableDocument(document);
  const problem =
    document.stage === 'ready'
      ? document.status === 'no_text'
        ? enums(`noTextReason.${document.noTextReason ?? 'unreadable'}`)
        : null
      : UNREADABLE_STATUSES.has(document.status)
        ? enums(`documentStatus.${document.status}`)
        : enums(`documentStage.${document.stage}`);
  const meta = [
    document.format === null ? null : enums(`documentFormat.${document.format}`),
    enums(`documentOrigin.${document.origin}`),
    problem,
  ].filter((part) => part !== null);
  const Icon = document.origin === 'uploaded' ? LockIcon : FileTextIcon;
  return (
    <li className="flex items-start gap-2 text-xs">
      <Icon aria-hidden="true" className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-heading truncate font-semibold" title={name}>
          {name}
        </span>
        <span className={cn(usable ? 'text-muted-foreground' : 'text-destructive')}>
          {meta.join(' · ')}
        </span>
      </span>
      {document.stage === 'ready' && usable ? (
        <OpenDocumentButton
          documentId={document.id}
          labels={{ open: t('open'), openName: readFrom('open', { name }) }}
        />
      ) : null}
    </li>
  );
}
