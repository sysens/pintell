'use client';

import { StatTile } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import {
  ActivityIcon,
  DatabaseIcon,
  FootprintsIcon,
  LayoutGridIcon,
  PercentIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { polling, REFRESH_INTERVALS } from '@/lib/polling';

/** The archive walk at a glance (legacy `BackfillPage` stat row). */
export function ArchiveTiles() {
  const t = useTranslations('consoleIngestion.backfill.tiles');
  const tValue = useTranslations('consoleLayout.value');
  const api = useApi();
  const format = useFormat();
  const query = useQuery({
    queryKey: queryKeys.partitions.summary,
    queryFn: ({ signal }) => api.console.partitions.summary({ signal }),
    ...polling(REFRESH_INTERVALS.dashboard),
  });
  const archive = query.data;

  if (query.isError && archive === undefined) {
    return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  }
  if (archive === undefined) {
    return null;
  }
  const state = archive.complete ? t('complete') : archive.enabled ? t('importing') : t('disabled');
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
      <StatTile
        icon={<LayoutGridIcon />}
        label={t('partitions')}
        value={t('partitionsValue', {
          completed: format.number(archive.partitionsCompleted),
          total: format.number(archive.partitionsTotal),
        })}
        description={t('pending', { count: format.number(archive.partitionsPending) })}
      />
      <StatTile
        icon={<PercentIcon />}
        label={t('coverage')}
        value={tValue('percent', { value: format.number(archive.percent) })}
      />
      <StatTile
        icon={<DatabaseIcon />}
        label={t('stored')}
        value={format.number(archive.noticesStored)}
        description={
          archive.upstreamTotal === null
            ? t('upstreamUnknown')
            : t('upstream', { total: format.number(archive.upstreamTotal) })
        }
      />
      <StatTile
        icon={<FootprintsIcon />}
        label={t('walked')}
        value={format.number(archive.rowsWalked)}
        description={t('reachable', { total: format.number(archive.rowsReachableKnown) })}
      />
      <StatTile
        icon={<ActivityIcon />}
        label={t('state')}
        value={<span className="text-base font-semibold tracking-normal">{state}</span>}
      />
    </div>
  );
}
