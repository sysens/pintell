'use client';

import type { QueueStats } from '@pintell/contracts';
import {
  EmptyState,
  PageHeader,
  Skeleton,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
} from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { ToneBadge } from '@/components/data/tone-badge';
import { AutoRefreshBar, useAutoRefresh } from '@/components/feedback/auto-refresh-bar';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat, type Formatters } from '@/lib/format/use-format';
import { polling, REFRESH_INTERVALS } from '@/lib/polling';

import { QueueFailures } from './queue-failures';

const COUNTS = ['waiting', 'active', 'delayed', 'failed', 'completed'] as const;

function QueueTable({ queues, format }: { queues: readonly QueueStats[]; format: Formatters }) {
  const t = useTranslations('consoleSystem.queues');
  return (
    <SectionCard title={t('countsTitle')} flush>
      <Table>
        <TableCaption className="sr-only">{t('caption')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('queue')}</TableHead>
            <TableHead>{t('state')}</TableHead>
            {COUNTS.map((count) => (
              <TableHead key={count} className="text-right">
                {t(count)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {queues.map((queue) => (
            <TableRow key={queue.name}>
              <TableCell className="font-mono text-sm font-semibold">{queue.name}</TableCell>
              <TableCell>
                <ToneBadge tone={queue.paused ? 'warning' : 'success'}>
                  {queue.paused ? t('paused') : t('running')}
                </ToneBadge>
              </TableCell>
              {COUNTS.map((count) => (
                <TableCell
                  key={count}
                  className={cn(
                    'text-right tabular-nums',
                    count === 'failed' &&
                      queue.counts.failed > 0 &&
                      'text-destructive font-semibold',
                  )}
                >
                  {format.number(queue.counts[count])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SectionCard>
  );
}

/** BullMQ queues (L-50): job counts and recent failures, refreshed every 10 s. */
export function QueuesView() {
  const t = useTranslations('consoleSystem.queues');
  const api = useApi();
  const format = useFormat();
  const refresh = useAutoRefresh();
  const query = useQuery({
    queryKey: queryKeys.queues,
    queryFn: ({ signal }) => api.console.queues({ signal }),
    ...polling(REFRESH_INTERVALS.queues, refresh.enabled),
  });
  const data = query.data;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <AutoRefreshBar
            updatedAt={query.dataUpdatedAt}
            intervalMs={REFRESH_INTERVALS.queues}
            enabled={refresh.enabled}
            onToggle={refresh.toggle}
            onRefresh={() => void query.refetch()}
            refreshing={query.isFetching}
          />
        }
      />
      {query.isError && data !== undefined ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {data === undefined ? (
        query.isError ? (
          <QueryError error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <Skeleton className="h-64" />
        )
      ) : data.queues.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <>
          <QueueTable queues={data.queues} format={format} />
          {data.queues
            .filter((queue) => queue.recentFailures.length > 0)
            .map((queue) => (
              <QueueFailures key={queue.name} queue={queue} format={format} />
            ))}
        </>
      )}
    </div>
  );
}
