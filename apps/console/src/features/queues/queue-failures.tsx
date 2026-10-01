'use client';

import type { QueueStats } from '@pintell/contracts';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import type { Formatters } from '@/lib/format/use-format';

/** The most recent failed jobs of one queue, newest first. */
export function QueueFailures({ queue, format }: { queue: QueueStats; format: Formatters }) {
  const t = useTranslations('consoleSystem.queues.failures');
  const tValue = useTranslations('consoleLayout.value');
  const title = t('title', { queue: queue.name });
  return (
    <SectionCard title={title} flush>
      <Table>
        <TableCaption className="sr-only">{title}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('failedAt')}</TableHead>
            <TableHead>{t('job')}</TableHead>
            <TableHead>{t('name')}</TableHead>
            <TableHead className="text-right">{t('attempts')}</TableHead>
            <TableHead>{t('reason')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {queue.recentFailures.map((failure) => (
            <TableRow key={failure.jobId}>
              <TableCell className="whitespace-nowrap">
                {failure.failedAt === null ? (
                  tValue('empty')
                ) : (
                  <time dateTime={failure.failedAt}>{format.dateTime(failure.failedAt)}</time>
                )}
              </TableCell>
              <TableCell className="font-mono text-xs break-all">{failure.jobId}</TableCell>
              <TableCell className="font-mono text-xs">{failure.name}</TableCell>
              <TableCell className="text-right tabular-nums">
                {format.number(failure.attemptsMade)}
              </TableCell>
              <TableCell>
                {failure.failedReason === null ? (
                  <span className="text-muted-foreground">{t('noReason')}</span>
                ) : (
                  <p className="max-w-xl font-mono text-xs break-words whitespace-pre-wrap">
                    {failure.failedReason}
                  </p>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SectionCard>
  );
}
