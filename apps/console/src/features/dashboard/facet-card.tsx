'use client';

import type { FacetCount } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import type { Formatters } from '@/lib/format/use-format';
import { useUpstreamLabel, type UpstreamGroup } from '@/lib/i18n/use-upstream-label';

/**
 * The largest values of one facet with their share of stored notices. Bars are
 * decorative: the count and the share are written out.
 */
export function FacetCard({
  title,
  rows,
  total,
  group,
  format,
}: {
  title: string;
  rows: readonly FacetCount[];
  total: number;
  group: UpstreamGroup;
  format: Formatters;
}) {
  const t = useTranslations('consoleDashboard.facets');
  const labelOf = useUpstreamLabel(group);
  return (
    <SectionCard title={title}>
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => {
            const share = total > 0 ? (row.count / total) * 100 : 0;
            const label = labelOf(row.value, row.label);
            return (
              <li
                key={row.value}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-sm"
              >
                <span className="truncate" title={label}>
                  {label}
                </span>
                <span className="text-right font-semibold tabular-nums">
                  {format.number(row.count)}
                  <span className="sr-only">
                    {' '}
                    ({t('share', { percent: format.number(Math.round(share * 10) / 10) })})
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="bg-muted col-span-2 h-1.5 overflow-hidden rounded-full"
                >
                  <span
                    className="bg-foreground/60 block h-full rounded-full"
                    style={{ width: `${String(Math.max(share, row.count > 0 ? 1 : 0))}%` }}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
