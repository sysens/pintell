'use client';

import type { MirrorStatus } from '@pintell/contracts';
import { KeyValueList, StatTile } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import type { Formatters } from '@/lib/format/use-format';

/** The status moves with every pull (two minutes apart by default). */
const REFRESH_MS = 30_000;

function Tiles({ status, format }: { status: MirrorStatus; format: Formatters }) {
  const t = useTranslations('consoleIngestion.mirror');
  const run = status.lastRun;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatTile label={t('mode.label')} value={t(`mode.${status.mode}`)} />
      <StatTile
        label={t('seq.label')}
        value={status.appliedSeq ?? t('seq.none')}
        description={
          status.announcedSeq === null
            ? undefined
            : t('seq.announced', { seq: status.announcedSeq })
        }
      />
      <StatTile
        label={t('lag.label')}
        value={status.lagSeconds === null ? t('lag.none') : format.duration(status.lagSeconds)}
        description={t('lag.hint')}
      />
      <StatTile
        label={t('lastRun.label')}
        value={run === null ? t('lastRun.none') : t(`lastRun.${run.status}`)}
        description={
          run === null
            ? undefined
            : run.error === null
              ? `${format.dateTime(run.at)} · ${t('lastRun.detail', {
                  events: format.number(run.events),
                  applied: format.number(run.applied),
                  compared: format.number(run.compared),
                })}`
              : t('lastRun.error', { error: run.error })
        }
      />
    </div>
  );
}

function Differences({ status, format }: { status: MirrorStatus; format: Formatters }) {
  const t = useTranslations('consoleIngestion.mirror.discrepancies');
  const { discrepancies } = status;
  if (discrepancies.total === 0) {
    return <p className="text-muted-foreground text-sm">{t('none')}</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">
        {t('title')} · {t('total', { count: format.number(discrepancies.total) })}
      </h3>
      <KeyValueList
        items={discrepancies.byField.map((item) => ({
          id: `${item.entity}:${item.field}`,
          label: t('field', { entity: item.entity, field: item.field }),
          value: format.number(item.count),
        }))}
      />
      <ul className="text-muted-foreground flex flex-col gap-1 text-xs">
        {discrepancies.samples.map((sample) => (
          <li key={`${sample.entity}:${sample.entityId}:${sample.field}`} className="break-all">
            {t('sample', {
              entity: sample.entity,
              id: sample.entityId,
              field: sample.field,
              local: sample.local ?? t('empty'),
              feed: sample.feed ?? t('empty'),
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The IFI Aggregator mirror (docs/MIRROR.md): mode, how far the feed is
 * applied, an upper bound of the lag, the last pull, and — in shadow mode —
 * the open differences between the feed and the rows Pintell's own ingest
 * stored. Nothing is shown while the mirror is off and has never run.
 */
export function MirrorCard({ format }: { format: Formatters }) {
  const t = useTranslations('consoleIngestion.mirror');
  const api = useApi();
  const query = useQuery({
    queryKey: queryKeys.mirror,
    queryFn: ({ signal }) => api.console.mirror({ signal }),
    refetchInterval: REFRESH_MS,
  });
  const status = query.data;
  // Nothing while loading either: with the mirror off (the default) the card never flashes.
  if (status === undefined ? !query.isError : status.mode === 'off' && status.cursorMode === null) {
    return null;
  }
  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      contentClassName="flex flex-col gap-4"
    >
      {query.isError && status === undefined ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : null}
      {status === undefined ? null : (
        <>
          <Tiles status={status} format={format} />
          {status.seeding === null ? null : (
            <p className="text-sm">
              {status.seeding.since === null
                ? t('seedingAll', {
                    phase: status.seeding.phase,
                    started: format.dateTime(status.seeding.startedAt),
                  })
                : t('seeding', {
                    phase: status.seeding.phase,
                    since: format.dateTime(status.seeding.since),
                    started: format.dateTime(status.seeding.startedAt),
                  })}
            </p>
          )}
          <Differences status={status} format={format} />
        </>
      )}
    </SectionCard>
  );
}
