'use client';

import type { CreateExpertCategoryInput, UpdateExpertCategoryInput } from '@pintell/api-client';
import type { ExpertCategory, ExpertCategoryListResponse } from '@pintell/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

import type { PositionChange } from './category-order';

/**
 * The category list is small and its answers are authoritative, so saved categories are
 * written straight into the cache. The directory is refreshed as well: its taxonomy
 * offers the active categories and its rows show category names.
 */
function useCategoryCache() {
  const queryClient = useQueryClient();
  return useCallback(
    (change: { saved?: readonly ExpertCategory[]; removed?: string }) => {
      queryClient.setQueryData<ExpertCategoryListResponse>(
        queryKeys.expertCategories,
        (current) => {
          if (current === undefined) {
            return current;
          }
          const saved = new Map((change.saved ?? []).map((item) => [item.id, item] as const));
          const kept = current.items
            .filter((item) => item.id !== change.removed)
            .map((item) => saved.get(item.id) ?? item);
          const added = [...saved.values()].filter(
            (item) => !current.items.some((existing) => existing.id === item.id),
          );
          return { items: [...kept, ...added] };
        },
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.experts.all });
    },
    [queryClient],
  );
}

export function useCreateCategory() {
  const api = useApi();
  const update = useCategoryCache();
  const t = useTranslations('consoleExperts.categoryDialog');
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (body: CreateExpertCategoryInput) => api.console.expertCategories.create(body),
    onSuccess: (created) => {
      update({ saved: [created] });
      succeeded(t('created', { name: created.name }));
    },
    onError: failed,
  });
}

export interface UpdateCategoryVariables {
  id: string;
  body: UpdateExpertCategoryInput;
}

/** One kind of edit (form, activation), each with its own success message. */
export function useUpdateCategory(successMessage: (saved: ExpertCategory) => string) {
  const api = useApi();
  const update = useCategoryCache();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: ({ id, body }: UpdateCategoryVariables) =>
      api.console.expertCategories.update(id, body),
    onSuccess: (saved) => {
      update({ saved: [saved] });
      succeeded(successMessage(saved));
    },
    onError: failed,
  });
}

/** Sends the position changes of one move together; a partial failure refetches the list. */
export function useMoveCategory() {
  const api = useApi();
  const queryClient = useQueryClient();
  const update = useCategoryCache();
  const t = useTranslations('consoleExperts.categories');
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (changes: readonly PositionChange[]) =>
      Promise.all(
        changes.map((change) =>
          api.console.expertCategories.update(change.id, { position: change.position }),
        ),
      ),
    onSuccess: (saved) => {
      update({ saved });
      succeeded(t('moved'));
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.expertCategories });
      failed(error);
    },
  });
}

export interface RemoveCategoryVariables {
  id: string;
  name: string;
}

/**
 * Deletes a category, or deactivates it when experts still carry it: the API decides and
 * the toast says which happened.
 */
export function useRemoveCategory() {
  const api = useApi();
  const update = useCategoryCache();
  const t = useTranslations('consoleExperts.categories');
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: ({ id }: RemoveCategoryVariables) => api.console.expertCategories.remove(id),
    onSuccess: (response, { id, name }) => {
      switch (response.outcome) {
        case 'deleted':
          update({ removed: id });
          succeeded(t('deletedOutcome', { name }));
          return;
        case 'deactivated':
          update({ saved: [response.category] });
          succeeded(
            t('deactivatedOutcome', {
              name: response.category.name,
              count: response.category.expertCount,
            }),
          );
          return;
      }
    },
    onError: failed,
  });
}
