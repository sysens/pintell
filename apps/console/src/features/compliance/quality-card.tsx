'use client';

import type { ExtractionQuality, ExtractionSpending } from '@pintell/contracts';
import { StatTile, cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import type { ContentFormatters } from '@/features/content-shared/format';
import type { Formatters } from '@/lib/format/use-format';

/**
 * A rate in [0, 1] as a tile's percentage and hint. Over an empty window the
 * tile shows a dash and says "not measured" in the hint, which a narrow tile
 * has room for.
 */
function useShare(content: ContentFormatters) {
  const t = useTranslations('consolePipeline.compliance.quality');
  return (rate: number | null, hint: string): { value: string; description: string } =>
    rate === null
      ? { value: '—', description: t('notMeasured') }
      : { value: content.percent(Math.round(rate * 10_000), 10_000), description: hint };
}

/**
 * How well extraction works lately, beside how much of it there is: runs that
 * failed or lost a layer, the share of criteria whose quote and figures were
 * found in the source, the share a profile can decide at all, which prompt
 * versions wrote the window's runs, and the spend against the ceilings.
 */
export function QualityCard({
  quality,
  spending,
  format,
  content,
}: {
  quality: ExtractionQuality;
  spending: ExtractionSpending | undefined;
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.compliance.quality');
  const share = useShare(content);
  const failing = quality.failed + quality.degraded > 0;
  return (
    <SectionCard
      title={t('title')}
      description={t('description', { days: quality.windowDays })}
      contentClassName="flex flex-col gap-4"
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatTile label={t('runs')} value={format.number(quality.runs)} />
        <StatTile
          label={t('failureRate')}
          {...share(
            quality.failureRate,
            t('failureRateHint', {
              failed: format.number(quality.failed),
              degraded: format.number(quality.degraded),
            }),
          )}
          className={failing ? 'border-warning' : undefined}
        />
        <StatTile
          label={t('groundingRate')}
          {...share(quality.groundingRate, t('groundingRateHint'))}
        />
        <StatTile
          label={t('valueMismatch')}
          value={format.number(quality.valueMismatch)}
          description={t('valueMismatchHint')}
        />
        <StatTile
          label={t('evaluableShare')}
          {...share(quality.evaluableShare, t('evaluableShareHint'))}
        />
      </div>
      <div className="grid gap-3 text-sm md:grid-cols-2">
        <div className="flex flex-col gap-1">
          <span className="font-semibold">{t('prompt')}</span>
          <span className="text-muted-foreground text-xs">
            {t('promptCurrent', { version: quality.currentPromptVersion })}
          </span>
          <ul className="text-muted-foreground text-xs">
            {quality.promptVersions.map((entry) => (
              <li
                key={entry.version}
                className={cn(entry.version !== quality.currentPromptVersion && 'text-foreground')}
              >
                {t('promptRuns', { version: entry.version, runs: entry.runs })}
              </li>
            ))}
          </ul>
          <span className="text-xs">
            {t('outdated', { count: format.number(quality.outdatedRequirements) })}
          </span>
        </div>
        {spending === undefined ? null : (
          <div className="flex flex-col gap-1">
            <span className="font-semibold">{t('spending')}</span>
            <span className={cn('text-xs', spending.capped === 'daily' && 'font-semibold')}>
              {t('spendDaily', {
                spent: content.usd(spending.spentTodayUsd),
                ceiling: content.usd(spending.dailyCapUsd),
              })}
            </span>
            <span className={cn('text-xs', spending.capped === 'monthly' && 'font-semibold')}>
              {t('spendMonthly', {
                spent: content.usd(spending.spentMonthUsd),
                ceiling: content.usd(spending.monthlyCapUsd),
              })}
            </span>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
