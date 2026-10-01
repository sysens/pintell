'use client';

import type { DocumentState, TenderDocuments, UploadKind } from '@pintell/contracts';
import { Skeleton } from '@pintell/ui';
import { FolderOpenIcon, LockIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { useApiErrorMessage } from '@/lib/api/browser';
import { isUsableDocument } from '@/lib/compliance/document-state';
import { useTenderDocuments } from '@/lib/compliance/queries';
import { useUploadTasks } from '@/lib/uploads/use-upload-tasks';

import { DocumentSlot } from './document-slot';

type SlotKind = 'tor' | 'bidding' | 'other';

const SLOTS: readonly { kind: SlotKind; once: boolean }[] = [
  { kind: 'tor', once: true },
  { kind: 'bidding', once: true },
  { kind: 'other', once: false },
];

/** The slot a held document belongs in: harvester kinds (project files, ESRS) count as "other". */
function slotOf(kind: DocumentState['kind']): SlotKind {
  return kind === 'tor' || kind === 'bidding' ? kind : 'other';
}

function heldBySlot(documents: TenderDocuments): Map<SlotKind, DocumentState[]> {
  const grouped = new Map<SlotKind, DocumentState[]>();
  for (const document of [...documents.mirrored, ...documents.uploads]) {
    const slot = slotOf(document.kind);
    grouped.set(slot, [...(grouped.get(slot) ?? []), document]);
  }
  return grouped;
}

function RequestContact({ contact }: { contact: NonNullable<TenderDocuments['requestContact']> }) {
  const t = useTranslations('webCompliance.documents');
  return (
    <div className="bg-subtle flex flex-col gap-0.5 rounded-md border px-3 py-2 text-xs">
      <p className="font-semibold">{t('requestContact')}</p>
      {contact.name === null ? null : <p>{contact.name}</p>}
      {contact.organization === null ? null : <p>{contact.organization}</p>}
      {contact.email === null ? null : (
        <a className="text-link hover:underline" href={`mailto:${contact.email}`}>
          {contact.email}
        </a>
      )}
      {contact.phone === null ? null : <p>{contact.phone}</p>}
      {contact.website === null ? null : (
        <a
          className="text-link break-all hover:underline"
          href={contact.website}
          target="_blank"
          rel="noopener noreferrer"
        >
          {contact.website}
        </a>
      )}
    </div>
  );
}

/**
 * The tender documents as slots — one per kind, each either filled or a
 * target — so the vendor sees at a glance that the ToR is already held and
 * only the bidding document is missing. Uploads are private to the
 * organization that sends them.
 */
export function DocumentSlots({ tenderId }: { tenderId: string }) {
  const t = useTranslations('webCompliance.documents');
  const describe = useApiErrorMessage();
  const documents = useTenderDocuments(tenderId);
  const uploads = useUploadTasks(tenderId);

  const onFile = (kind: UploadKind, file: File): void => {
    uploads.uploadFile(kind, file);
  };
  const onUrl = (kind: UploadKind, url: string): void => {
    uploads.submitUrl(kind, url);
  };

  if (documents.data === undefined) {
    return (
      <PanelFrame title={t('title')} icon={<FolderOpenIcon aria-hidden="true" />}>
        {documents.error === null ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <p role="alert" className="text-destructive text-sm">
            {describe(documents.error)}
          </p>
        )}
      </PanelFrame>
    );
  }
  const held = heldBySlot(documents.data);
  return (
    <PanelFrame title={t('title')} icon={<FolderOpenIcon aria-hidden="true" />}>
      <div className="flex flex-col gap-3">
        <p className="text-muted-foreground text-xs">
          {documents.data.canExtract ? t('leadPartial') : t('lead')}
        </p>
        {SLOTS.map((slot) => {
          const inSlot = held.get(slot.kind) ?? [];
          return (
            <DocumentSlot
              key={slot.kind}
              kind={slot.kind}
              title={t(`slot.${slot.kind}.title`)}
              hint={t(`slot.${slot.kind}.hint`)}
              held={inSlot}
              tasks={uploads.tasks.filter((task) => task.kind === slot.kind)}
              closed={slot.once && inSlot.some(isUsableDocument)}
              onFile={onFile}
              onUrl={onUrl}
              onDismiss={uploads.dismiss}
            />
          );
        })}
        {documents.data.requestContact === null ? null : (
          <RequestContact contact={documents.data.requestContact} />
        )}
        <p className="text-muted-foreground flex items-start gap-1.5 text-xs">
          <LockIcon aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
          {t('privacy')}
        </p>
      </div>
    </PanelFrame>
  );
}
