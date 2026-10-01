'use client';

import type {
  CreateRequirementKeyInput,
  MergeRequirementKeyInput,
  UpdateRequirementKeyInput,
} from '@pintell/api-client';
import { isApiRequestError } from '@pintell/api-client';
import { toast } from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

/**
 * Vocabulary changes. Not optimistic: the list is small and refetched at once, and a key's
 * labels also appear on every requirement filed under it, so those lists refresh too.
 */
function useRefreshVocabulary() {
  const queryClient = useQueryClient();
  return (requirementsToo: boolean) => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.requirementKeys.all });
    if (requirementsToo) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.requirements.all });
    }
  };
}

/** Field-level refusals (a taken key, invalid fields) are shown in the form by the caller. */
export function useCreateKey() {
  const t = useTranslations('consoleReview.keys');
  const api = useApi();
  const refresh = useRefreshVocabulary();
  const { succeeded } = useFeedback();
  return useMutation({
    mutationFn: (body: CreateRequirementKeyInput) => api.console.requirementKeys.create(body),
    onSuccess: (created) => {
      refresh(false);
      succeeded(t('create.created', { key: created.key }));
    },
  });
}

export function useUpdateKey(key: string) {
  const t = useTranslations('consoleReview.keys');
  const api = useApi();
  const refresh = useRefreshVocabulary();
  const { succeeded } = useFeedback();
  return useMutation({
    mutationFn: (body: UpdateRequirementKeyInput) => api.console.requirementKeys.update(key, body),
    onSuccess: (updated) => {
      refresh(true);
      succeeded(t('edit.saved', { key: updated.key }));
    },
  });
}

/** Only unused, non-canonical keys can go; the API answers `conflict` for the rest. */
export function useDeleteKey(key: string) {
  const t = useTranslations('consoleReview.keys');
  const tLayout = useTranslations('consoleLayout.failure');
  const api = useApi();
  const refresh = useRefreshVocabulary();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: () => api.console.requirementKeys.remove(key),
    onSuccess: () => {
      refresh(false);
      succeeded(t('remove.deleted', { key }));
    },
    onError: (error) => {
      if (isApiRequestError(error) && error.code === 'conflict') {
        toast.error(tLayout('actionFailed'), { description: t('remove.inUse') });
        refresh(false);
        return;
      }
      failed(error);
    },
  });
}

/** Re-files every requirement of `key` under the target and deletes `key`. */
export function useMergeKey(key: string) {
  const t = useTranslations('consoleReview.keys');
  const api = useApi();
  const refresh = useRefreshVocabulary();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (body: MergeRequirementKeyInput) => api.console.requirementKeys.merge(key, body),
    onSuccess: (result) => {
      refresh(true);
      succeeded(t('merge.merged', { count: result.moved, key: result.into.key }));
    },
    onError: failed,
  });
}
