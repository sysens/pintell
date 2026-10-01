'use client';

import type { SyncRun } from '@pintell/contracts';
import { Alert, AlertDescription, AlertTitle } from '@pintell/ui';
import { CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { Formatters } from '@/lib/format/use-format';

/**
 * The newest run, in a sentence (legacy `LastRunSummary`): the table is the record, this
 * answers what an operator opens the page for — did the sync run, and did it find anything.
 */
export function LastRunBanner({ run, format }: { run: SyncRun; format: Formatters }) {
  const t = useTranslations('consoleIngestion.syncRuns.lastRun');
  const tSource = useTranslations('enums.sourceShort');
  const failed = run.status === 'failed';
  const running = run.status === 'running';
  const nothingNew = run.created === 0 && run.updated === 0;
  const counts = {
    created: format.number(run.created),
    updated: format.number(run.updated),
    seen: format.number(run.noticesSeen),
  };
  const Icon = failed ? CircleAlertIcon : running ? LoaderCircleIcon : CircleCheckIcon;

  return (
    <Alert variant={failed ? 'destructive' : running ? 'info' : 'success'} role="status">
      <Icon aria-hidden="true" className={running ? 'animate-spin' : undefined} />
      <AlertTitle>
        {t('title', { source: tSource(run.source), started: format.dateTime(run.startedAt) })}
        {run.durationSeconds === null ? null : (
          <span className="text-muted-foreground font-normal">
            {' · '}
            {format.duration(run.durationSeconds)}
          </span>
        )}
      </AlertTitle>
      <AlertDescription>
        {failed
          ? t('failed', { error: run.errorMessage ?? t('noError') })
          : running
            ? t('running', counts)
            : nothingNew
              ? t('nothing', counts)
              : t('found', counts)}
      </AlertDescription>
    </Alert>
  );
}
