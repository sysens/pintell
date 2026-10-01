'use client';

import type { ConsoleJob, ConsoleJobState, JobAccepted } from '@pintell/contracts';
import { LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, type ReactNode } from 'react';

import { ErrorDetail } from '@/components/data/error-detail';
import { type Tone, ToneBadge } from '@/components/data/tone-badge';

import { isJobRunning, useJob } from './use-job';

const TONE: Readonly<Record<ConsoleJobState, Tone>> = {
  waiting: 'info',
  delayed: 'info',
  active: 'warning',
  completed: 'success',
  failed: 'danger',
  missing: 'neutral',
};

/**
 * The state of a job an operator just queued, followed until it ends. `children`
 * renders its summary once it completed; `onSettled` runs once when it stops running,
 * so the screen it affects can refresh.
 */
export function JobStatus({
  accepted,
  onSettled,
  children,
}: {
  accepted: JobAccepted | null;
  onSettled?: (job: ConsoleJob) => void;
  children?: (job: ConsoleJob) => ReactNode;
}) {
  const t = useTranslations('consoleIngestion.job');
  const query = useJob(accepted);
  const job = query.data;
  const settledFor = useRef<string | null>(null);

  useEffect(() => {
    if (job === undefined || isJobRunning(job) || settledFor.current === job.id) {
      return;
    }
    settledFor.current = job.id;
    onSettled?.(job);
  }, [job, onSettled]);

  if (accepted === null) {
    return null;
  }
  if (job === undefined) {
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-xs" role="status">
        <LoaderCircleIcon className="size-3.5 animate-spin" aria-hidden="true" />
        {t('loading', { id: accepted.jobId })}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2" role="status" aria-live="polite">
      <p className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted-foreground">{t('label', { id: job.id })}</span>
        <ToneBadge tone={TONE[job.state]}>{t(`state.${job.state}`)}</ToneBadge>
        {isJobRunning(job) ? (
          <LoaderCircleIcon className="size-3.5 animate-spin" aria-hidden="true" />
        ) : null}
      </p>
      {job.state === 'failed' ? <ErrorDetail message={job.failedReason} /> : null}
      {job.state === 'missing' ? (
        <p className="text-muted-foreground text-xs">{t('missing')}</p>
      ) : null}
      {job.state === 'completed' && children !== undefined ? children(job) : null}
    </div>
  );
}
