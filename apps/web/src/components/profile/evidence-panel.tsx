'use client';

import type { EvidenceDocument } from '@pintell/contracts';
import {
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from '@pintell/ui';
import { useMutation } from '@tanstack/react-query';
import { DownloadIcon, FileTextIcon, InfoIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { DetailSection } from '@/components/market/detail-section';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import { formatCalendarDate } from '@/lib/format/dates';
import { PROFILE_SECTION_IDS } from '@/lib/profile/sections';

import { EvidenceUploadForm } from './evidence-upload-form';

function documentName(document: EvidenceDocument): string {
  return document.label ?? document.filename;
}

/**
 * The organization's evidence documents (M3 §2): what each fact can point at.
 * Members read and download them; an administrator uploads and deletes. A
 * deleted document is unlinked from every fact that cited it, so the dialog
 * says those facts become claimed again.
 */
export function EvidencePanel({
  documents,
  canEdit,
  onUploaded,
  onRemoved,
}: {
  documents: readonly EvidenceDocument[];
  canEdit: boolean;
  onUploaded: (document: EvidenceDocument) => void;
  onRemoved: (documentId: string) => void;
}) {
  const t = useTranslations('webProfile.evidence');
  const common = useTranslations('common');
  const types = useTranslations('enums.vocab.evidence_types');
  const locale = useLocale();
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<EvidenceDocument | null>(null);
  const download = useMutation({
    mutationFn: (documentId: string) => api.organization.evidence.file(documentId),
    onSuccess: (file) => {
      window.open(file.url, '_blank', 'noopener,noreferrer');
    },
    onError: (error) => {
      toast.error(describe(error));
    },
  });
  const remove = useMutation({
    mutationFn: (documentId: string) => api.organization.evidence.remove(documentId),
    onSuccess: (_, documentId) => {
      setRemoving(null);
      onRemoved(documentId);
      toast.success(t('removed'));
    },
  });

  return (
    <DetailSection
      id={PROFILE_SECTION_IDS.evidence}
      title={t('title')}
      description={t('lead')}
      icon={<FileTextIcon aria-hidden="true" />}
    >
      <div className="@container flex flex-col gap-4">
        {canEdit ? null : (
          <p className="text-muted-foreground flex items-start gap-2 text-xs">
            <InfoIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            {t('readOnly')}
          </p>
        )}
        {documents.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t('empty')}</p>
        ) : (
          <ul className="divide-border flex flex-col divide-y rounded-md border">
            {documents.map((document) => (
              <li key={document.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 p-3">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-foreground truncate text-sm font-medium">
                    {documentName(document)}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {types(document.evidenceType)}
                    {document.issuedOn === null
                      ? null
                      : ` · ${t('issued', { date: formatCalendarDate(document.issuedOn, locale) })}`}
                    {document.label === null ? null : ` · ${document.filename}`}
                  </span>
                </span>
                <Badge
                  variant="outline"
                  size="sm"
                  radius="full"
                  className={
                    document.status === 'stored' ? 'text-foreground' : 'text-muted-foreground'
                  }
                >
                  {t(`status.${document.status}`)}
                </Badge>
                {document.status === 'stored' ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('download', { name: documentName(document) })}
                    disabled={download.isPending}
                    onClick={() => {
                      download.mutate(document.id);
                    }}
                  >
                    <DownloadIcon aria-hidden="true" />
                  </Button>
                ) : null}
                {canEdit ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('remove', { name: documentName(document) })}
                    onClick={() => {
                      remove.reset();
                      setRemoving(document);
                    }}
                  >
                    <Trash2Icon aria-hidden="true" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {!canEdit ? null : adding ? (
          <EvidenceUploadForm
            onUploaded={(document) => {
              setAdding(false);
              onUploaded(document);
              toast.success(t('uploaded'));
            }}
            onCancel={() => {
              setAdding(false);
            }}
          />
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => {
              setAdding(true);
            }}
          >
            <PlusIcon aria-hidden="true" />
            {t('add')}
          </Button>
        )}
      </div>
      <Dialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRemoving(null);
          }
        }}
      >
        <DialogContent closeLabel={common('action.close')}>
          <DialogHeader>
            <DialogTitle>{t('removeTitle')}</DialogTitle>
            <DialogDescription>{t('removeBody')}</DialogDescription>
          </DialogHeader>
          {remove.error === null ? null : (
            <p role="alert" className="text-destructive-foreground text-sm">
              {describe(remove.error)}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{common('action.cancel')}</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (removing !== null) {
                  remove.mutate(removing.id);
                }
              }}
            >
              {t('removeConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DetailSection>
  );
}
