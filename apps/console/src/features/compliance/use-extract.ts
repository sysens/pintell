'use client';

import type { ExtractActionInput } from '@pintell/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

/**
 * Queues an extraction job. The answer is the job, never its result: the toast names
 * the job and `onQueued` switches the screen to its fast poll, which shows the runs land.
 */
export function useExtract(onQueued: () => void) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { failed, jobQueued } = useFeedback();
  return useMutation({
    mutationFn: (body: ExtractActionInput) => api.console.actions.extract(body),
    onSuccess: (job) => {
      jobQueued(job);
      onQueued();
      void queryClient.invalidateQueries({ queryKey: queryKeys.compliance });
      void queryClient.invalidateQueries({ queryKey: queryKeys.queues });
    },
    onError: failed,
  });
}
