'use client';

import type { ConsoleOverview } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { YearHistogram } from '@/components/charts/year-histogram';
import { SectionCard } from '@/components/data/section-card';
import type { Formatters } from '@/lib/format/use-format';

/** Notices per publication year, with the translated labels the chart needs. */
export function HistogramCard({
  perYear,
  format,
  className,
}: {
  perYear: ConsoleOverview['perYear'];
  format: Formatters;
  className?: string;
}) {
  const t = useTranslations('consoleDashboard.histogram');
  const peak = perYear.reduce<ConsoleOverview['perYear'][number] | null>(
    (best, row) => (best === null || row.count > best.count ? row : best),
    null,
  );
  const years = perYear.map((row) => row.year);
  const summary =
    peak === null
      ? t('empty')
      : t('summary', {
          years: years.length,
          first: Math.min(...years),
          last: Math.max(...years),
          peakYear: peak.year,
          peakCount: peak.count,
        });

  return (
    <SectionCard title={t('title')} description={t('description')} className={className}>
      <YearHistogram
        data={perYear}
        formatNumber={format.number}
        labels={{
          title: t('title'),
          summary,
          year: t('year'),
          count: t('notices'),
          empty: t('empty'),
          bar: (year, count) => t('bar', { year, count }),
        }}
      />
    </SectionCard>
  );
}
