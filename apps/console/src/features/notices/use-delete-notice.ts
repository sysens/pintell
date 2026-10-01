'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

/**
 * Deletes a manual notice (the API refuses a bank's) and returns to the list. The open
 * detail is only marked stale: refetching it now would flash "not found" before leaving.
 */
export function useDeleteNotice(noticeId: string) {
  const t = useTranslations('consolePipeline.notices.detail');
  const api = useApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: () => api.console.notices.remove(noticeId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notices.detail(noticeId),
        refetchType: 'none',
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notices.lists });
      void queryClient.invalidateQueries({ queryKey: queryKeys.explorer.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all });
      succeeded(t('deleted', { id: noticeId }));
      router.push('/notices');
    },
    onError: failed,
  });
}
