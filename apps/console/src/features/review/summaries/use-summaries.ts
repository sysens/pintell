'use client';

import type { ConsoleSummaryListParams, ReviewSummaryInput } from '@pintell/api-client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

import { isCorrection } from './summary-draft';

export function useSummaryList(params: ConsoleSummaryListParams) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.summaries.list(params),
    queryFn: ({ signal }) => api.console.summaries.list(params, { signal }),
    placeholderData: keepPreviousData,
  });
}

export function useSummary(noticeId: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.summaries.detail(noticeId),
    queryFn: ({ signal }) => api.console.summaries.get(noticeId, { signal }),
  });
}

/**
 * Records a decision on a reading. Not optimistic: the reading reaches vendors (or stops
 * reaching them) with the server's answer, and the queue is refetched after it.
 */
export function useSummaryReview(noticeId: string, onDone: () => void) {
  const api = useApi();
  const t = useTranslations('consoleReview.summaries.decision');
  const queryClient = useQueryClient();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (body: ReviewSummaryInput) => api.console.summaries.review(noticeId, body),
    onSuccess: (updated, body) => {
      queryClient.setQueryData(queryKeys.summaries.detail(noticeId), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.summaries.all });
      succeeded(
        body.decision === 'rejected'
          ? t('rejected')
          : isCorrection(body)
            ? t('corrected')
            : t('approved'),
      );
      onDone();
    },
    onError: failed,
  });
}
