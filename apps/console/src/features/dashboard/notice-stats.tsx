'use client';

import type { ConsoleOverview } from '@pintell/contracts';
import { StatTile } from '@pintell/ui';
import {
  CalendarRangeIcon,
  DatabaseIcon,
  FileCheck2Icon,
  GlobeIcon,
  HourglassIcon,
  RefreshCwIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { Formatters } from '@/lib/format/use-format';

/** Headline figures of the mirror, each with its icon; the stale ones say so in words above. */
export function NoticeStats({
  notices,
  freshness,
  format,
  now,
}: {
  notices: ConsoleOverview['notices'];
  freshness: ConsoleOverview['freshness'];
  format: Formatters;
  now: number;
}) {
  const t = useTranslations('consoleDashboard.stats');
  const tValue = useTranslations('consoleLayout.value');
  const tFacets = useTranslations('consoleDashboard.facets');
  const range =
    notices.earliestPublishedOn === null || notices.latestPublishedOn === null
      ? tValue('empty')
      : t('rangeValue', {
          from: format.calendarDate(notices.earliestPublishedOn),
          to: format.calendarDate(notices.latestPublishedOn),
        });
  const share =
    notices.total > 0
      ? tFacets('share', {
          percent: format.number(Math.round((notices.open / notices.total) * 1000) / 10),
        })
      : undefined;

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
      <StatTile icon={<DatabaseIcon />} label={t('total')} value={format.number(notices.total)} />
      <StatTile
        icon={<FileCheck2Icon />}
        label={t('open')}
        value={format.number(notices.open)}
        description={share}
      />
      <StatTile
        icon={<HourglassIcon />}
        label={t('closingSoon')}
        value={format.number(notices.closingWithin7Days)}
      />
      <StatTile
        icon={<GlobeIcon />}
        label={t('countries')}
        value={format.number(notices.countries)}
      />
      <StatTile
        icon={<CalendarRangeIcon />}
        label={t('range')}
        value={<span className="text-base font-semibold tracking-normal">{range}</span>}
        description={t('undated', { count: notices.withoutPublishedDate })}
      />
      <StatTile
        icon={<RefreshCwIcon />}
        label={t('lastSync')}
        value={
          <span className="text-base font-semibold tracking-normal">
            {freshness.lastSyncedAt === null
              ? t('never')
              : format.relative(freshness.lastSyncedAt, now)}
          </span>
        }
        description={
          freshness.lastSyncedAt === null ? undefined : format.dateTime(freshness.lastSyncedAt)
        }
        className={freshness.stale ? 'border-destructive/50' : undefined}
      />
    </div>
  );
}
