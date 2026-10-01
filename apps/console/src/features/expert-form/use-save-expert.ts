'use client';

import type { SaveExpertInput } from '@pintell/api-client';
import type { ConsoleExpert } from '@pintell/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';

import { useExpertFormApi } from './api-context';

/**
 * Creates the expert, or replaces the whole profile when editing (`PUT` is a full
 * replace). On success the profile is cached, every expert list and count is refetched,
 * the operator is told, and `onSaved` moves on (to the profile page).
 */
export function useSaveExpert(expertId: string | null, onSaved: (expert: ConsoleExpert) => void) {
  const api = useExpertFormApi();
  const queryClient = useQueryClient();
  const t = useTranslations('consoleExpertForm.status');
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (body: SaveExpertInput) =>
      expertId === null ? api.experts.create(body) : api.experts.replace(expertId, body),
    onSuccess: (expert) => {
      queryClient.setQueryData(queryKeys.experts.detail(expert.id), expert);
      void queryClient.invalidateQueries({ queryKey: queryKeys.experts.all });
      // A category's expert count changes with every profile filed under it.
      void queryClient.invalidateQueries({ queryKey: queryKeys.expertCategories });
      succeeded(
        expertId === null
          ? t('created', { name: expert.fullName })
          : t('updated', { name: expert.fullName }),
      );
      onSaved(expert);
    },
    onError: failed,
  });
}

/** Asks the browser to confirm a reload or tab close while the form has unsaved changes. */
export function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [active]);
}
