'use client';

import type {
  ConsoleRequirement,
  ConsoleRequirementListResponse,
  ReviewDecision,
} from '@pintell/contracts';
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

import { useKeyLabel } from '../shared/use-requirement-keys';
import { withoutRow, withRow } from './queue-model';

export interface ReviewVariables {
  row: ConsoleRequirement;
  decision: ReviewDecision;
  /** Already validated against `reviewRequirementBodySchema`. */
  note?: string;
}

const REVIEW_MUTATION = [...queryKeys.requirements.all, 'review'] as const;

/**
 * Approves or rejects one requirement, optimistically: the row leaves the cached queue page
 * at once so the operator can move on, and comes back (with a toast) if the API refuses.
 * The queue and the compliance counts are refetched once the last decision in flight
 * settles; refetching earlier would bring back rows whose decisions are still on the way.
 */
export function useReviewDecision(listKey: QueryKey) {
  const t = useTranslations('consoleReview.queue');
  const api = useApi();
  const queryClient = useQueryClient();
  const keyLabel = useKeyLabel();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationKey: REVIEW_MUTATION,
    mutationFn: ({ row, decision, note }: ReviewVariables) =>
      api.console.requirements.review(
        row.id,
        note === undefined ? { decision } : { decision, note },
      ),
    onMutate: async ({ row }: ReviewVariables) => {
      await queryClient.cancelQueries({ queryKey: listKey });
      const page = queryClient.getQueryData<ConsoleRequirementListResponse>(listKey);
      const index = page === undefined ? -1 : page.items.findIndex((item) => item.id === row.id);
      if (page !== undefined && index !== -1) {
        queryClient.setQueryData<ConsoleRequirementListResponse>(listKey, withoutRow(page, row.id));
      }
      return { index };
    },
    onError: (error, { row }, removed) => {
      if (removed !== undefined && removed.index !== -1) {
        queryClient.setQueryData<ConsoleRequirementListResponse>(listKey, (page) =>
          page === undefined ? page : withRow(page, row, removed.index),
        );
      }
      failed(error);
    },
    onSuccess: (_updated, { row, decision }) => {
      const key = keyLabel(row.key, row.labels);
      succeeded(decision === 'approved' ? t('approved', { key }) : t('rejected', { key }));
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: REVIEW_MUTATION }) === 1) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.requirements.all });
        void queryClient.invalidateQueries({ queryKey: queryKeys.compliance });
      }
    },
  });
}
