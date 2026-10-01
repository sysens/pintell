'use client';

import { isApiRequestError, type SaveManualNoticeInput } from '@pintell/api-client';
import type { ConsoleNoticeDetail } from '@pintell/contracts';
import { toast } from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useErrorText, useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';

import { useNoticeFormApi } from './api-context';
import type { PendingFile } from './draft';
import { uploadFiles, type FailedUpload } from './upload-files';

export interface SaveRequest {
  body: SaveManualNoticeInput;
  files: readonly PendingFile[];
}

/** Which picked file is going up, while the files follow a saved notice. */
export interface UploadProgress {
  current: number;
  total: number;
}

/** The 409 the API answers when the id a notice would take is already held. */
export function isDuplicateNotice(error: Error): boolean {
  return isApiRequestError(error) && error.code === 'duplicate_notice';
}

/**
 * Creates the notice, or replaces it when editing (`PUT` is a full replace), then uploads
 * the picked files to it. The notice is saved even when a file fails; the operator is told
 * which, and that background steps the API could not queue run with the periodic sweeps.
 */
export function useSaveNotice(
  noticeId: string | null,
  onSaved: (notice: ConsoleNoticeDetail) => void,
) {
  const api = useNoticeFormApi();
  const queryClient = useQueryClient();
  const t = useTranslations('consoleNoticeForm.status');
  const errorText = useErrorText();
  const { failed, succeeded } = useFeedback();
  const [progress, setProgress] = useState<UploadProgress | null>(null);

  const mutation = useMutation({
    mutationFn: async ({ body, files }: SaveRequest) => {
      const saved =
        noticeId === null
          ? await api.notices.create(body)
          : await api.notices.update(noticeId, body);
      const failedUploads = await uploadFiles(api, saved.notice.id, files, (index) => {
        setProgress({ current: index + 1, total: files.length });
      });
      return { saved, failedUploads };
    },
    onSuccess: ({ saved, failedUploads }) => {
      const { notice, followUps } = saved;
      queryClient.setQueryData(queryKeys.notices.detail(notice.id), notice);
      void queryClient.invalidateQueries({ queryKey: queryKeys.notices.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.explorer.notice(notice.id) });
      succeeded(
        noticeId === null ? t('created', { id: notice.id }) : t('updated', { id: notice.id }),
      );
      if (followUps.failed.length > 0) {
        toast.warning(t('followUpsFailed'), { description: t('followUpsFailedBody') });
      }
      if (failedUploads.length > 0) {
        toast.warning(t('uploadsFailed', { count: failedUploads.length }), {
          description: uploadFailureText(failedUploads),
        });
      }
      onSaved(notice);
    },
    onError: (error) => {
      if (isDuplicateNotice(error)) {
        // The check was answered before someone else took the id: ask it again.
        void queryClient.invalidateQueries({ queryKey: [...queryKeys.notices.all, 'duplicates'] });
      }
      failed(error);
    },
    onSettled: () => {
      setProgress(null);
    },
  });

  function uploadFailureText(failures: readonly FailedUpload[]): string {
    const names = failures.map((failure) => failure.name).join(', ');
    const reason = failures.find((failure) => failure.error !== null)?.error ?? null;
    const body = t('uploadsFailedBody', { files: names });
    return reason === null ? body : `${body} ${errorText(reason).message}`;
  }

  return { ...mutation, progress };
}
