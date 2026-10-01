'use client';

import type { ComplianceStatus } from '@pintell/contracts';
import { Alert, AlertDescription, AlertTitle, Progress, StatTile, cn } from '@pintell/ui';
import { InfoIcon, TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import type { ContentFormatters } from '@/features/content-shared/format';
import type { Formatters } from '@/lib/format/use-format';

/**
 * What changes how every number below reads, stated first: the schedule is off, notices
 * have stalled past the retry cap, no model key is set (a working state: the free rule
 * layer still runs), a spend ceiling holds extraction to that layer, runs have been
 * failing, or stored requirements were read by an older prompt.
 */
export function ComplianceAlerts({
  status,
  content,
}: {
  status: ComplianceStatus;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.compliance.alerts');
  const { spending, quality } = status;
  const capped = spending?.capped ?? null;
  return (
    <>
      {spending === undefined || capped === null ? null : (
        <Alert variant="warning" role="status">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>
            {capped === 'daily' ? t('spendDailyTitle') : t('spendMonthlyTitle')}
          </AlertTitle>
          <AlertDescription>
            {t('spendBody', {
              spent: content.usd(
                capped === 'daily' ? spending.spentTodayUsd : spending.spentMonthUsd,
              ),
              ceiling: content.usd(
                capped === 'daily' ? spending.dailyCapUsd : spending.monthlyCapUsd,
              ),
            })}
          </AlertDescription>
        </Alert>
      )}
      {quality === undefined || quality.failed + quality.degraded === 0 ? null : (
        <Alert variant="warning" role="status">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>
            {t('failuresTitle', {
              count: quality.failed + quality.degraded,
              days: quality.windowDays,
            })}
          </AlertTitle>
          <AlertDescription>{t('failuresBody')}</AlertDescription>
        </Alert>
      )}
      {quality === undefined || quality.outdatedRequirements === 0 ? null : (
        <Alert variant="info" role="status">
          <InfoIcon aria-hidden="true" />
          <AlertTitle>{t('driftTitle', { count: quality.outdatedRequirements })}</AlertTitle>
          <AlertDescription>
            {t('driftBody', { version: quality.currentPromptVersion })}
          </AlertDescription>
        </Alert>
      )}
      {status.autoExtract ? null : (
        <Alert variant="warning" role="status">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>{t('autoOffTitle')}</AlertTitle>
          <AlertDescription>{t('autoOffBody')}</AlertDescription>
        </Alert>
      )}
      {status.active.stalled > 0 ? (
        <Alert variant="warning" role="status">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>{t('stalledTitle', { count: status.active.stalled })}</AlertTitle>
          <AlertDescription>{t('stalledBody')}</AlertDescription>
        </Alert>
      ) : null}
      {status.modelAvailable ? null : (
        <Alert variant="info" role="status">
          <InfoIcon aria-hidden="true" />
          <AlertTitle>{t('noModelTitle')}</AlertTitle>
          <AlertDescription>{t('noModelBody')}</AlertDescription>
        </Alert>
      )}
    </>
  );
}

/** "Is every open tender read?" — the question the screen is organised around. */
export function CoverageCard({
  status,
  format,
  content,
}: {
  status: ComplianceStatus;
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.compliance.coverage');
  const { active } = status;
  const percent = active.notices === 0 ? 0 : (active.read / active.notices) * 100;
  const allRead = active.notices > 0 && active.pending === 0 && active.stalled === 0;

  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      contentClassName="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-3">
          <Progress value={percent} aria-label={t('progressLabel')} className="flex-1" />
          <span className="w-14 text-right text-sm font-semibold tabular-nums">
            {content.percent(active.read, active.notices)}
          </span>
        </div>
        <p className={cn('text-xs', allRead ? 'text-success-foreground' : 'text-muted-foreground')}>
          {active.notices === 0
            ? t('none')
            : allRead
              ? t('allRead', { total: format.number(active.notices) })
              : t('readOf', {
                  read: format.number(active.read),
                  total: format.number(active.notices),
                })}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile label={t('notices')} value={format.number(active.notices)} />
        <StatTile label={t('read')} value={format.number(active.read)} />
        <StatTile
          label={t('pending')}
          value={format.number(active.pending)}
          description={t('pendingHint')}
        />
        <StatTile
          label={t('stalled')}
          value={format.number(active.stalled)}
          description={t('stalledHint')}
          className={active.stalled > 0 ? 'border-warning' : undefined}
        />
        <StatTile
          label={t('withRequirements')}
          value={format.number(active.withRequirements)}
          description={t('withRequirementsHint')}
        />
        <StatTile
          label={t('withExperts')}
          value={format.number(active.withExperts)}
          description={t('withExpertsHint')}
        />
      </div>
    </SectionCard>
  );
}
