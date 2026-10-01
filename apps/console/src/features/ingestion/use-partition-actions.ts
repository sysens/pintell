'use client';

import type { Partition } from '@pintell/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

/** Rescan, reset and run for archive partitions; each refreshes the partition list. */
export function usePartitionActions() {
  const t = useTranslations('consoleIngestion.backfill');
  const api = useApi();
  const queryClient = useQueryClient();
  const { failed, jobQueued, succeeded } = useFeedback();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.partitions.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.overview });
  };

  const rescan = useMutation({
    mutationFn: () => api.console.partitions.rescan(),
    onSuccess: (result) => {
      succeeded(t('rescanDone', { created: result.created, total: result.total }));
      refresh();
    },
    onError: failed,
  });
  const reset = useMutation({
    mutationFn: (partition: Partition) => api.console.partitions.reset(partition.id),
    onSuccess: (updated) => {
      succeeded(t('resetDone', { label: updated.label }));
      refresh();
    },
    onError: failed,
  });
  const run = useMutation({
    mutationFn: (partition: Partition) => api.console.partitions.run(partition.id),
    onSuccess: (job) => {
      jobQueued(job);
      refresh();
    },
    onError: failed,
  });

  return { rescan, reset, run };
}

export type PartitionActions = ReturnType<typeof usePartitionActions>;
