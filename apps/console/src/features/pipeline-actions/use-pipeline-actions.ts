'use client';

import type {
  BackfillActionInput,
  EnrichActionInput,
  ExtractActionInput,
  SyncActionInput,
} from '@pintell/api-client';
import type { JobAccepted } from '@pintell/contracts';
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

/**
 * A manual run that answers with its queued job, never the result: the toast names the
 * job, `accepted` lets the screen follow it, and the screens that show its effect are
 * refreshed so a fast job's outcome appears without a manual reload.
 */
export function useQueuedAction<TVariables>(
  run: (variables: TVariables) => Promise<JobAccepted>,
  refresh: readonly QueryKey[] = [],
) {
  const queryClient = useQueryClient();
  const { failed, jobQueued } = useFeedback();
  const [accepted, setAccepted] = useState<JobAccepted | null>(null);
  const mutation = useMutation({
    mutationFn: run,
    onSuccess: (job: JobAccepted) => {
      jobQueued(job);
      setAccepted(job);
      for (const queryKey of [queryKeys.queues, ...refresh]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
    onError: failed,
  });
  return { mutation, accepted };
}

const INGEST_SCREENS: readonly QueryKey[] = [
  queryKeys.overview,
  queryKeys.syncRuns.all,
  queryKeys.partitions.all,
];

/** Sync, backfill, enrichment and extraction runs (legacy `SystemPage` triggers). */
export function usePipelineActions() {
  const api = useApi();
  const sync = useQueuedAction(
    (input: SyncActionInput) => api.console.actions.sync(input),
    INGEST_SCREENS,
  );
  const backfill = useQueuedAction(
    (input: BackfillActionInput) => api.console.actions.backfill(input),
    INGEST_SCREENS,
  );
  const enrich = useQueuedAction(
    (input: EnrichActionInput) => api.console.actions.enrich(input),
    [queryKeys.overview],
  );
  const extract = useQueuedAction(
    (input: ExtractActionInput) => api.console.actions.extract(input),
    [queryKeys.compliance],
  );
  return {
    sync: sync.mutation,
    backfill: backfill.mutation,
    enrich: enrich.mutation,
    extract: extract.mutation,
  };
}
