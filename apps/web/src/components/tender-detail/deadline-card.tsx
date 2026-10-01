import type { TenderDetail } from '@pintell/contracts';
import { Alert, AlertDescription } from '@pintell/ui';
import { AlarmClockIcon, GlobeIcon, TargetIcon, TriangleAlertIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { TenderCountdown } from '@/components/tenders/tender-countdown';
import { formatCalendarDate, formatInstant, zoneCity } from '@/lib/format/dates';

import { PanelFrame } from './panel-frame';

/**
 * The submission deadline in the borrower's own time zone (the time the notice
 * published), a live countdown while open, and how far the instant can be
 * trusted: exact, approximate for countries spanning several zones, or an
 * assumed end of day when no time was published.
 */
export function DeadlineCard({ tender }: { tender: TenderDetail }) {
  const locale = useLocale();
  const t = useTranslations('webTenders.deadline');
  const aside = useTranslations('webTenders.aside');
  const timeLeft = useTranslations('common.timeLeft');
  const enums = useTranslations('enums');
  const forecast = useTranslations('webTenders.forecast');
  const deadline = tender.deadline;
  const icon = <AlarmClockIcon aria-hidden="true" />;
  if (deadline === null) {
    return (
      <PanelFrame title={t('title')} icon={icon}>
        <p className="text-muted-foreground text-sm">
          {tender.kind === 'current' ? timeLeft('none') : forecast('notOpen')}
        </p>
      </PanelFrame>
    );
  }
  const zone = deadline.timezone;
  const local =
    zone === null || deadline.localTime === null ? null : formatInstant(deadline.at, locale, zone);
  const open = tender.stage === 'open';
  return (
    <PanelFrame
      title={t('title')}
      icon={icon}
      footer={open ? t('viewerClock') : undefined}
      panelClassName="flex flex-col gap-3"
    >
      <p className="text-heading font-display text-xl leading-tight font-semibold">
        {local === null
          ? t('dateOnly', { date: formatCalendarDate(deadline.date, locale) })
          : t('localTime', { date: local.date, time: local.time })}
      </p>
      {open ? (
        <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2">
          <span className="text-muted-foreground text-xs font-semibold">{aside('timeLeft')}</span>
          <TenderCountdown deadline={deadline.at} className="h-6 px-2 text-[0.8125rem]" />
        </div>
      ) : null}
      <ul className="text-muted-foreground flex flex-col gap-1.5 text-xs">
        {zone === null ? null : (
          <li className="flex items-start gap-2">
            <GlobeIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            {t('zone', { zone: `${zoneCity(zone)} (${zone})` })}
          </li>
        )}
        <li className="flex items-start gap-2">
          <TargetIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          {t('precision', { precision: enums(`deadlinePrecision.${deadline.precision}`) })}
        </li>
      </ul>
      {deadline.precision === 'approximate_zone' && zone !== null ? (
        <Alert variant="warning" className="px-3 py-2">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="text-xs">
            {timeLeft('approximate', { zone: zoneCity(zone) })}
          </AlertDescription>
        </Alert>
      ) : null}
    </PanelFrame>
  );
}
