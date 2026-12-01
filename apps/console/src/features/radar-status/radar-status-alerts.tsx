'use client';

import { type ConsoleRadarStatus, RADAR_PANEL_STALE_DAYS } from '@pintell/contracts';
import { Alert, AlertDescription, AlertTitle } from '@pintell/ui';
import { InfoIcon, TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import type { Formatters } from '@/lib/format/use-format';

/** Days before the staleness guard at which the list is worth a warning. */
const LIST_WARN_DAYS = 3;

/** `HH:MM` of an ISO instant in UTC: the sweep's schedule, as the API dated it. */
export function utcTime(iso: string): string {
  return iso.slice(11, 16);
}

function Notice({
  tone,
  title,
  children,
}: {
  tone: 'warning' | 'destructive' | 'info';
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <Alert variant={tone} role="status">
      {tone === 'info' ? <InfoIcon aria-hidden="true" /> : <TriangleAlertIcon aria-hidden="true" />}
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

/**
 * What is wrong, stated first and worst first: a sweep that did not run, sanction checks
 * that stopped or are about to, an old Panel register, failed project runs, and results
 * still waiting under older rules. A healthy radar shows none of them.
 */
export function RadarStatusAlerts({
  status,
  format,
}: {
  status: ConsoleRadarStatus;
  format: Formatters;
}) {
  const t = useTranslations('consolePipeline.radar.alerts');
  const { sweep, sanctions, panel } = status;
  const waiting =
    status.notices.outdated +
    status.notices.missing +
    status.projects.outdated +
    status.projects.missing;
  const listDate = sanctions.confirmedAt === null ? null : format.dateTime(sanctions.confirmedAt);
  const daysLeft = sanctions.daysLeft;
  return (
    <>
      {sweep.state === 'missed' ? (
        <Notice tone="destructive" title={t('missedTitle')}>
          {t('missedBody', { due: format.dateTime(sweep.dueAt) })}
        </Notice>
      ) : null}
      {sweep.state === 'never' ? (
        <Notice tone="info" title={t('neverTitle')}>
          {t('neverBody', { time: utcTime(sweep.dueAt) })}
        </Notice>
      ) : null}
      {listDate === null ? (
        <Notice tone="destructive" title={t('noListTitle')}>
          {t('noListBody')}
        </Notice>
      ) : sanctions.stale ? (
        <Notice tone="destructive" title={t('staleListTitle')}>
          {t('staleListBody', { date: listDate, days: sanctions.freshDays })}
        </Notice>
      ) : daysLeft !== null && daysLeft <= LIST_WARN_DAYS && sanctions.stopsOn !== null ? (
        <Notice tone="warning" title={t('soonListTitle', { days: daysLeft })}>
          {t('soonListBody', { date: listDate, stopsOn: format.calendarDate(sanctions.stopsOn) })}
        </Notice>
      ) : null}
      {panel.stale ? (
        <Notice tone="warning" title={t('panelTitle')}>
          {t('panelBody', { days: RADAR_PANEL_STALE_DAYS })}
        </Notice>
      ) : null}
      {sweep.failed !== null && sweep.failed > 0 ? (
        <Notice tone="warning" title={t('failedTitle', { count: sweep.failed })}>
          {t('failedBody')}
        </Notice>
      ) : null}
      {waiting > 0 ? (
        <Notice tone="info" title={t('outdatedTitle', { count: waiting })}>
          {t('outdatedBody', { version: status.rulesVersion })}
        </Notice>
      ) : null}
    </>
  );
}
