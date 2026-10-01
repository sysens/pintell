import type { TenderStats } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { cn, Progress, StatTile } from '@pintell/ui';
import {
  AlarmClockIcon,
  BriefcaseBusinessIcon,
  CalendarClockIcon,
  DatabaseIcon,
  GlobeIcon,
  HistoryIcon,
  TagsIcon,
  type LucideIcon,
} from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { formatCalendarDate } from '@/lib/format/dates';
import { formatNumber, formatPercent } from '@/lib/format/numbers';

interface Figure {
  id: string;
  icon: LucideIcon;
  label: string;
  value: string;
  /** Dates read as text, not as a headline number, so they are set smaller. */
  date?: boolean;
  description?: string;
}

/**
 * The headline figures above the list (legacy `TenderListPage`). The feed and
 * the archive answer different questions, so they show different sets: what
 * can be bid on now, or how much of the record is held and how far back.
 */
export async function ListStats({
  stats,
  focus,
  locale,
}: {
  stats: TenderStats;
  focus: boolean;
  locale: Locale;
}) {
  const t = await getTranslations('webTenders.stats');
  const number = (value: number) => formatNumber(value, locale);
  const date = (value: string | null) =>
    value === null ? t('none') : formatCalendarDate(value, locale);
  const latest: Figure = {
    id: 'latest',
    icon: CalendarClockIcon,
    label: t('latestNotice'),
    value: date(stats.latestPublishedOn),
    date: true,
  };
  const figures: Figure[] = focus
    ? [
        {
          id: 'open',
          icon: BriefcaseBusinessIcon,
          label: t('openOpportunities'),
          value: number(stats.focus.total),
        },
        {
          id: 'today',
          icon: AlarmClockIcon,
          label: t('closingToday'),
          value: number(stats.focus.closingToday),
        },
        {
          id: 'countries',
          icon: GlobeIcon,
          label: t('countries'),
          value: number(stats.focus.countries),
        },
        {
          id: 'categorised',
          icon: TagsIcon,
          label: t('categorised'),
          value:
            stats.focus.total === 0
              ? t('none')
              : formatPercent(stats.focus.categorised / stats.focus.total, locale),
          description: t('categorisedHint'),
        },
        latest,
      ]
    : [
        {
          id: 'mirrored',
          icon: DatabaseIcon,
          label: t('noticesMirrored'),
          value: number(stats.totalNotices),
        },
        {
          id: 'open',
          icon: BriefcaseBusinessIcon,
          label: t('currentlyOpen'),
          value: number(stats.openNotices),
        },
        {
          id: 'countries',
          icon: GlobeIcon,
          label: t('countriesRegions'),
          value: number(stats.countries),
        },
        latest,
        {
          id: 'since',
          icon: HistoryIcon,
          label: t('archiveBackTo'),
          value: date(stats.earliestPublishedOn),
          date: true,
        },
      ];
  return (
    <section
      aria-label={t('label')}
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
    >
      {figures.map((figure, index) => (
        <StatTile
          key={figure.id}
          icon={<figure.icon />}
          label={figure.label}
          value={
            figure.date === true ? (
              <span className="text-base leading-tight font-semibold tracking-normal">
                {figure.value}
              </span>
            ) : (
              figure.value
            )
          }
          description={figure.description}
          className={cn(
            'p-3.5 max-sm:[&>[aria-hidden]]:hidden',
            index === figures.length - 1 && 'max-sm:col-span-2',
          )}
        />
      ))}
    </section>
  );
}

/**
 * Shown only while the World Bank archive walk is still running: partitions
 * done of planned, and notices stored of the upstream total when it is known.
 */
export async function ArchiveProgress({
  archive,
  locale,
}: {
  archive: TenderStats['archive'];
  locale: Locale;
}) {
  if (!archive.enabled || archive.complete) {
    return null;
  }
  const t = await getTranslations('webTenders.archive');
  const stored = formatNumber(archive.noticesStored, locale);
  return (
    <div
      role="status"
      className="bg-card flex flex-col gap-2 rounded-lg border px-4 py-3 text-xs shadow-xs"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-semibold">
          {t('importing', {
            percent: formatNumber(Math.floor(archive.percent), locale),
            done: formatNumber(archive.partitionsCompleted, locale),
            total: archive.partitionsTotal,
          })}
        </span>
        <span className="text-muted-foreground">
          {archive.upstreamTotal === null
            ? t('stored', { stored })
            : t('storedOf', { stored, total: formatNumber(archive.upstreamTotal, locale) })}
        </span>
      </div>
      <Progress
        value={Math.max(1, Math.min(100, archive.percent))}
        aria-label={t('label')}
        className="h-1.5"
      />
    </div>
  );
}
