'use client';

import type { AiUsage } from '@pintell/contracts';
import { Button, PageHeader, Skeleton, StatTile } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { type ContentFormatters, useContentFormat } from '@/features/content-shared/format';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { type Formatters, useFormat } from '@/lib/format/use-format';

import { BreakdownCards, CallsCards, useDuration } from './ai-usage-tables';

const WINDOWS = [1, 7, 30, 90] as const;
const REFRESH_MS = 60_000;

function UsageTiles({
  usage,
  format,
  content,
}: {
  usage: AiUsage;
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.aiUsage.tiles');
  const duration = useDuration(format);
  const { totals } = usage;
  const rate = totals.requests === 0 ? null : totals.ok / totals.requests;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
      <StatTile label={t('requests')} value={format.number(totals.requests)} />
      <StatTile
        label={t('successRate')}
        value={rate === null ? '—' : content.percent(Math.round(rate * 10_000), 10_000)}
        description={t('successHint', {
          ok: format.number(totals.ok),
          failed: format.number(totals.failed),
        })}
      />
      <StatTile
        label={t('failed')}
        value={format.number(totals.failed)}
        className={totals.failed > 0 ? 'border-warning' : undefined}
      />
      <StatTile label={t('inputTokens')} value={format.number(totals.inputTokens)} />
      <StatTile
        label={t('outputTokens')}
        value={format.number(totals.outputTokens)}
        description={t('outputHint')}
      />
      <StatTile label={t('cost')} value={content.usd(totals.costUsd)} />
      <StatTile label={t('averageTime')} value={duration(totals.averageMs)} />
    </div>
  );
}

/**
 * Every model call the platform made (`ai_calls`): how many, how many failed
 * and why, the tokens and the cost — by feature, model and day, and the latest
 * calls one by one. Refreshes every minute while the tab is visible.
 */
export function AiUsageView() {
  const t = useTranslations('consolePipeline.aiUsage');
  const api = useApi();
  const format = useFormat();
  const content = useContentFormat();
  const [days, setDays] = useState<(typeof WINDOWS)[number]>(7);
  const query = useQuery({
    queryKey: queryKeys.aiUsage(days),
    queryFn: ({ signal }) => api.console.aiUsage(days, { signal }),
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
  });
  const data = query.data;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <div className="flex items-center gap-1" role="group" aria-label={t('window')}>
            {WINDOWS.map((window) => (
              <Button
                key={window}
                size="sm"
                variant={window === days ? 'default' : 'outline'}
                aria-pressed={window === days}
                onClick={() => {
                  setDays(window);
                }}
              >
                {t('days', { days: window })}
              </Button>
            ))}
          </div>
        }
      />
      {query.isError && data !== undefined ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {data === undefined ? (
        query.isError ? (
          <QueryError error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <div className="flex flex-col gap-4" aria-hidden="true">
            <Skeleton className="h-24" />
            <Skeleton className="h-64" />
          </div>
        )
      ) : (
        <>
          <div className="text-muted-foreground flex flex-col gap-0.5 text-sm">
            <p>{t(`route.${data.route}`, { gateway: data.gateway ?? '' })}</p>
            <p>
              <span
                className={data.extraction.automatic ? 'text-foreground font-semibold' : undefined}
              >
                {t(data.extraction.automatic ? 'extraction.on' : 'extraction.off')}
              </span>{' '}
              {t('extraction.spend', {
                today: content.usd(data.extraction.spentTodayUsd),
                dailyCap: content.usd(data.extraction.dailyCapUsd),
                month: content.usd(data.extraction.spentMonthUsd),
                monthlyCap: content.usd(data.extraction.monthlyCapUsd),
              })}
            </p>
          </div>
          <UsageTiles usage={data} format={format} content={content} />
          <BreakdownCards usage={data} format={format} content={content} />
          <CallsCards usage={data} format={format} content={content} />
        </>
      )}
    </div>
  );
}
