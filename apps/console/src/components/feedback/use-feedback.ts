'use client';

import type { JobAccepted } from '@pintell/contracts';
import { toast } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { describeError } from '@/lib/api/errors';

export interface ErrorText {
  message: string;
  reference: string | null;
}

/** A failed call explained in the interface language, with the API's request id. */
export function useErrorText(): (error: Error) => ErrorText {
  const t = useTranslations();
  return useCallback(
    (error: Error) => {
      const { code, requestId } = describeError(error);
      return {
        message: code === null ? t('errors.client.unexpected') : t(`errors.code.${code}`),
        reference: requestId === null ? null : t('consoleLayout.failure.reference', { requestId }),
      };
    },
    [t],
  );
}

/** Toasts for mutation outcomes: failures, queued jobs and plain successes. */
export function useFeedback() {
  const t = useTranslations('consoleLayout');
  const errorText = useErrorText();
  const failed = useCallback(
    (error: Error) => {
      const { message, reference } = errorText(error);
      toast.error(t('failure.actionFailed'), {
        description: reference === null ? message : `${message} ${reference}`,
      });
    },
    [t, errorText],
  );
  const jobQueued = useCallback(
    (job: JobAccepted) => {
      toast.success(t('job.queued'), { description: t('job.queuedDetail', job) });
    },
    [t],
  );
  const succeeded = useCallback((message: string) => {
    toast.success(message);
  }, []);
  return { failed, jobQueued, succeeded };
}
