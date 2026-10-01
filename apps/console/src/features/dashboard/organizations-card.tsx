'use client';

import type { ConsoleOverview } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import type { Formatters } from '@/lib/format/use-format';

const SEGMENTS = [
  { key: 'confirmed', fill: 'bg-success' },
  { key: 'pending', fill: 'bg-warning' },
  { key: 'rejected', fill: 'bg-destructive' },
] as const;

/**
 * Vendor organizations by review status: the total, a segmented meter in the status
 * colours (decorative; every count is written out beside its label and dot) and the
 * three counts with their share.
 */
export function OrganizationsCard({
  organizations,
  format,
}: {
  organizations: ConsoleOverview['organizations'];
  format: Formatters;
}) {
  const t = useTranslations('consoleDashboard.organizations');
  const tValue = useTranslations('consoleLayout.value');
  const { total } = organizations;
  const share = (count: number) => (total > 0 ? (count / total) * 100 : 0);

  return (
    <SectionCard title={t('title')} contentClassName="flex flex-col gap-5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-muted-foreground text-xs font-medium">{t('total')}</span>
        <span className="text-heading text-[1.625rem] leading-none font-semibold tracking-[-0.02em] tabular-nums">
          {format.number(total)}
        </span>
      </div>
      <div aria-hidden="true" className="bg-muted flex h-2 gap-0.5 overflow-hidden rounded-full">
        {SEGMENTS.map(({ key, fill }) =>
          organizations[key] > 0 ? (
            <span
              key={key}
              className={cn('h-full first:rounded-l-full last:rounded-r-full', fill)}
              style={{ width: `${String(Math.max(share(organizations[key]), 1.5))}%` }}
            />
          ) : null,
        )}
      </div>
      <ul aria-label={t('breakdown')} className="flex flex-col gap-2.5">
        {SEGMENTS.map(({ key, fill }) => (
          <li key={key} className="flex items-center gap-2.5 text-sm">
            <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', fill)} />
            <span className="flex-1">{t(key)}</span>
            <span className="text-muted-foreground text-xs tabular-nums">
              {tValue('percent', { value: format.number(Math.round(share(organizations[key]))) })}
            </span>
            <span className="text-heading w-14 text-right font-semibold tabular-nums">
              {format.number(organizations[key])}
            </span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
