'use client';

import type { ConsoleSystem, ServiceCheck } from '@pintell/contracts';
import { cn, IconTile, KeyValueList, PageHeader, Skeleton } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { ServerCogIcon, ServerOffIcon } from 'lucide-react';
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

import { ConfigTable, WorkersTable } from './system-tables';

const CHECKS = [
  'database',
  'redis',
  'permify',
  'queues',
] as const satisfies readonly (keyof ConsoleSystem['checks'])[];

const SERVICE_ICON = { ok: ServerCogIcon, down: ServerOffIcon } as const;

/** One dependency: its name, latency and state; a failure also shows the API's detail. */
function CheckTile({
  name,
  check,
  format,
}: {
  name: string;
  check: ServiceCheck;
  format: Formatters;
}) {
  const t = useTranslations('consoleSystem.system');
  const Icon = SERVICE_ICON[check.ok ? 'ok' : 'down'];
  return (
    <div
      className={cn(
        'bg-card flex flex-col gap-3 rounded-lg border p-4',
        !check.ok && 'border-destructive/50',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile size="sm" variant="frame">
            <Icon aria-hidden="true" />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-heading text-sm font-semibold">{name}</h2>
            <p className="text-muted-foreground text-xs tabular-nums">
              {check.latencyMs === null
                ? t('noLatency')
                : t('latency', { value: format.number(Math.round(check.latencyMs)) })}
            </p>
          </div>
        </div>
        <ToneBadge tone={check.ok ? 'success' : 'danger'}>
          {check.ok ? t('healthy') : t('unavailable')}
        </ToneBadge>
      </div>
      {check.detail === null ? null : (
        <p className="bg-muted rounded-md px-2.5 py-2 font-mono text-xs break-words whitespace-pre-wrap">
          {check.detail}
        </p>
      )}
    </div>
  );
}

/** System status (L-50): dependency health, workers and configuration; polls every 30 s. */
export function SystemView() {
  const t = useTranslations('consoleSystem.system');
  const api = useApi();
  const format = useFormat();
  const refresh = useAutoRefresh();
  const query = useQuery({
    queryKey: queryKeys.system,
    queryFn: ({ signal }) => api.console.system({ signal }),
    ...polling(REFRESH_INTERVALS.system, refresh.enabled),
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
            intervalMs={REFRESH_INTERVALS.system}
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
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
            {CHECKS.map((check) => (
              <Skeleton key={check} className="h-[4.5rem] rounded-lg" />
            ))}
          </div>
        )
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {CHECKS.map((check) => (
              <CheckTile
                key={check}
                name={t(`checks.${check}`)}
                check={data.checks[check]}
                format={format}
              />
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="flex flex-col gap-4">
              <SectionCard title={t('api')}>
                <KeyValueList
                  items={[
                    { id: 'version', label: t('version'), value: <code>{data.version}</code> },
                    { id: 'environment', label: t('environment'), value: data.environment },
                  ]}
                />
              </SectionCard>
              <WorkersTable workers={data.workers} format={format} />
            </div>
            <div className="xl:col-span-2">
              <ConfigTable config={data.config} format={format} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
