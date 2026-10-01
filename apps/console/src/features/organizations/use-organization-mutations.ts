'use client';

import type {
  BulkOrganizationReviewInput,
  QuotaPolicyInput,
  UpdateConsoleOrganizationInput,
} from '@pintell/api-client';
import type {
  BulkOrganizationReviewResponse,
  BulkReviewOutcome,
  ConsoleOrganizationDetail,
  QuotaPolicy,
} from '@pintell/contracts';
import { toast } from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

/**
 * One kind of change to an organization (decision, plan, limit), with its own success
 * message. Not optimistic: a status change grants or withdraws product access, so the
 * screen shows the server's answer, not a guess. The detail cache takes the answer
 * directly; lists and the dashboard counts are refetched.
 */
export function useUpdateOrganization(
  id: string,
  successMessage: (updated: ConsoleOrganizationDetail) => string,
) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (body: UpdateConsoleOrganizationInput) =>
      api.console.organizations.update(id, body),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.organizations.detail(id), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.organizations.lists });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview });
      succeeded(successMessage(updated));
    },
    onError: failed,
  });
}

/** How many organizations each outcome of a bulk decision covers. */
export function countOutcomes(
  response: BulkOrganizationReviewResponse,
): Record<BulkReviewOutcome, number> {
  const counts: Record<BulkReviewOutcome, number> = {
    updated: 0,
    unchanged: 0,
    not_found: 0,
    failed: 0,
  };
  for (const result of response.results) {
    counts[result.outcome] += 1;
  }
  return counts;
}

/**
 * One decision for the selected organizations (legacy "confirm/reject selected"). Each is
 * decided as a single one would be; the toast says how many changed and warns when any
 * could not be finished (repeating the action finishes them).
 */
export function useReviewOrganizations(onDone: () => void) {
  const api = useApi();
  const t = useTranslations('consoleOrganizations.bulk');
  const queryClient = useQueryClient();
  const { failed } = useFeedback();
  return useMutation({
    mutationFn: (body: BulkOrganizationReviewInput) => api.console.organizations.reviewMany(body),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.organizations.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview });
      const counts = countOutcomes(response);
      const summary = t('result', {
        updated: counts.updated,
        unchanged: counts.unchanged + counts.not_found,
      });
      if (counts.failed > 0) {
        toast.warning(summary, { description: t('partlyFailed', { count: counts.failed }) });
      } else {
        toast.success(summary);
      }
      onDone();
    },
    onError: failed,
  });
}

/** Saves the per-plan token policy; organizations follow it unless they have their own limit. */
export function useUpdateQuotaPolicy(successMessage: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (body: QuotaPolicyInput) => api.console.quotaPolicy.update(body),
    onSuccess: (policy: QuotaPolicy) => {
      queryClient.setQueryData(queryKeys.quotaPolicy, policy);
      void queryClient.invalidateQueries({ queryKey: queryKeys.organizations.all });
      succeeded(successMessage);
    },
    onError: failed,
  });
}
