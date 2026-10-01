'use client';

import { hashKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

export interface DeleteExpertVariables {
  id: string;
  /** For the confirmation toast; the profile is gone once it shows. */
  name: string;
}

/**
 * Deletes a profile, then refreshes the directory, its facet counts and the taxonomy
 * counts. The deleted profile's own query is only marked stale: the profile page may
 * still be on screen until it navigates away, and refetching it would flash "not found".
 */
export function useDeleteExpert(onDeleted?: () => void) {
  const api = useApi();
  const queryClient = useQueryClient();
  const t = useTranslations('consoleExperts.row');
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: ({ id }: DeleteExpertVariables) => api.console.experts.remove(id),
    onSuccess: (_result, { id, name }) => {
      const detail = queryKeys.experts.detail(id);
      const detailHash = hashKey(detail);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.experts.all,
        predicate: (query) => query.queryHash !== detailHash,
      });
      void queryClient.invalidateQueries({ queryKey: detail, refetchType: 'none' });
      succeeded(t('deleted', { name }));
      onDeleted?.();
    },
    onError: failed,
  });
}
