'use client';

import type { ConsoleJob, JobAccepted } from '@pintell/contracts';
import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { pollWhile } from '@/lib/polling';

/** A job an operator is watching: polled every few seconds until it ends. */
const JOB_POLL_MS = 3000;

export function isJobRunning(job: ConsoleJob): boolean {
  return job.state === 'waiting' || job.state === 'delayed' || job.state === 'active';
}

/**
 * Follows one queued job until it completes, fails or is trimmed. Only a single job can
 * be followed: an action that queued several (enrichment steps) answers with joined ids.
 */
export function useJob(accepted: JobAccepted | null) {
  const api = useApi();
  const single = accepted !== null && !accepted.jobId.includes(',') ? accepted : null;
  return useQuery({
    queryKey: queryKeys.job(single?.queue ?? '', single?.jobId ?? ''),
    queryFn: ({ signal }) => {
      if (single === null) {
        throw new RangeError('no job to follow');
      }
      return api.console.job(single.queue, single.jobId, { signal });
    },
    enabled: single !== null,
    refetchInterval: pollWhile(isJobRunning, JOB_POLL_MS),
  });
}
