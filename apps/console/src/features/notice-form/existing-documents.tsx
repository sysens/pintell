'use client';

import type { ManualNoticeDocument, ManualNoticeRecord } from '@pintell/contracts';
import { Badge, Button } from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { useFeedback } from '@/components/feedback/use-feedback';
import { ExternalLink } from '@/features/content-shared/content-links';
import { queryKeys } from '@/lib/api/query-keys';

import { useNoticeFormApi } from './api-context';

function documentName(document: ManualNoticeDocument): string | null {
  return document.title ?? document.filename ?? document.url;
}

/**
 * The documents a saved manual notice already has, each removable after a confirmation
 * (an upload made for the notice is deleted with it). Removal is immediate, not part of
 * the form's save.
 */
export function ExistingDocuments({
  noticeId,
  documents,
}: {
  noticeId: string;
  documents: readonly ManualNoticeDocument[];
}) {
  const t = useTranslations('consoleNoticeForm.documents');
  const tEnums = useTranslations('enums');
  const tConfirm = useTranslations('consoleLayout.confirm');
  const tAction = useTranslations('common.action');
  const api = useNoticeFormApi();
  const queryClient = useQueryClient();
  const { failed, succeeded } = useFeedback();
  const [removing, setRemoving] = useState<ManualNoticeDocument | null>(null);
  const remove = useMutation({
    mutationFn: (documentId: string) => api.notices.removeDocument(noticeId, documentId),
    onSuccess: (_, documentId) => {
      queryClient.setQueryData<ManualNoticeRecord>(queryKeys.notices.manual(noticeId), (current) =>
        current === undefined
          ? current
          : { ...current, documents: current.documents.filter((doc) => doc.id !== documentId) },
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.notices.detail(noticeId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all });
      setRemoving(null);
      succeeded(t('removed'));
    },
    onError: failed,
  });

  if (documents.length === 0) {
    return <p className="text-muted-foreground text-sm">{t('empty')}</p>;
  }

  const removingName = removing === null ? null : (documentName(removing) ?? t('untitled'));
  return (
    <>
      <ul className="flex flex-col divide-y rounded-md border">
        {documents.map((document) => {
          const name = documentName(document) ?? t('untitled');
          return (
            <li key={document.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {document.url === null ? (
                  <span className="text-sm font-medium break-all">{name}</span>
                ) : (
                  <ExternalLink href={document.url} className="text-sm font-medium">
                    {name}
                  </ExternalLink>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">{tEnums(`documentKind.${document.kind}`)}</Badge>
                  <Badge variant="secondary">{tEnums(`documentStatus.${document.status}`)}</Badge>
                  {document.uploadedHere ? (
                    <Badge variant="outline">{t('uploadedHere')}</Badge>
                  ) : null}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setRemoving(document);
                }}
              >
                <Trash2Icon aria-hidden="true" />
                {t('remove')}
                <span className="sr-only">{name}</span>
              </Button>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRemoving(null);
          }
        }}
        title={t('removeTitle', { name: removingName ?? '' })}
        description={removing?.uploadedHere === true ? t('removeUploadBody') : t('removeBody')}
        confirmLabel={t('remove')}
        cancelLabel={tAction('cancel')}
        pendingLabel={tConfirm('working')}
        pending={remove.isPending}
        destructive
        onConfirm={() => {
          if (removing !== null) {
            remove.mutate(removing.id);
          }
        }}
      />
    </>
  );
}
