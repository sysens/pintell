'use client';

import type { Notification, NotificationKind } from '@pintell/contracts';
import { Button, cn } from '@pintell/ui';
import {
  AlarmClockIcon,
  BadgeCheckIcon,
  CheckIcon,
  FileCheck2Icon,
  FileWarningIcon,
  GaugeIcon,
  HistoryIcon,
  RadarIcon,
  SearchIcon,
  ShieldXIcon,
  type LucideIcon,
} from 'lucide-react';
import { useLocale, useTimeZone, useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { notificationHref } from '@/lib/alerts/notification-href';
import { formatInstant, relativeTime } from '@/lib/format/dates';
import { useNow } from '@/lib/format/use-now';

/*
 * Icons are monochrome; only the kinds that report a real outcome (confirmed,
 * rejected, failed, running low) take that status's text colour, and the kind
 * is always written out beside the icon.
 */
const KIND: Readonly<Record<NotificationKind, { icon: LucideIcon; tone: string }>> = {
  saved_search_match: { icon: SearchIcon, tone: 'text-foreground' },
  deadline_reminder: { icon: AlarmClockIcon, tone: 'text-foreground' },
  document_ready: { icon: FileCheck2Icon, tone: 'text-foreground' },
  document_failed: { icon: FileWarningIcon, tone: 'text-destructive-foreground' },
  organization_confirmed: { icon: BadgeCheckIcon, tone: 'text-success-foreground' },
  organization_rejected: { icon: ShieldXIcon, tone: 'text-destructive-foreground' },
  quota_warning: { icon: GaugeIcon, tone: 'text-warning-foreground' },
  profile_freshness: { icon: HistoryIcon, tone: 'text-warning-foreground' },
  radar_signal: { icon: RadarIcon, tone: 'text-warning-foreground' },
};

/** The notification as one sentence, built here from its kind and data. */
function useNotificationText(): (notification: Notification) => string {
  const t = useTranslations('webAlerts.notification');
  const errors = useTranslations('errors.code');
  const radarCodes = useTranslations('enums.radarCode');
  const locale = useLocale();
  const timeZone = useTimeZone() ?? 'Asia/Tashkent';
  return (notification) => {
    switch (notification.kind) {
      case 'saved_search_match':
        return t('savedSearchMatch', {
          name: notification.data.savedSearchName,
          count: notification.data.matches,
        });
      case 'deadline_reminder': {
        const at = formatInstant(notification.data.deadlineAt, locale, timeZone);
        return t('deadline', { title: notification.data.title, date: at.date, time: at.time });
      }
      case 'document_ready':
        return notification.data.requirementsFound === null
          ? t('documentReady', { name: notification.data.filename ?? t('document') })
          : t('documentReadyFound', {
              name: notification.data.filename ?? t('document'),
              count: notification.data.requirementsFound,
            });
      case 'document_failed':
        return t('documentFailed', {
          name: notification.data.filename ?? t('document'),
          reason: errors(notification.data.code),
        });
      case 'organization_confirmed':
        return t('confirmed');
      case 'organization_rejected':
        return notification.data.note === null
          ? t('rejected')
          : t('rejectedNote', { note: notification.data.note });
      case 'quota_warning':
        return t('quota', { percent: notification.data.usedPercent });
      case 'profile_freshness':
        return t('freshness', { count: notification.data.items.length });
      case 'radar_signal':
        return t('radarSignal', {
          title: notification.data.title,
          checks: notification.data.codes.map((code) => radarCodes(code)).join(', '),
        });
    }
  };
}

/**
 * One notification as a ledger row: kind, age and an unread mark in mono above
 * its sentence (built here from kind and data), which links where it leads,
 * and "mark read" on the right.
 */
export function NotificationItem({
  notification,
  onRead,
  busy,
}: {
  notification: Notification;
  onRead: (id: string) => void;
  busy: boolean;
}) {
  const t = useTranslations('webAlerts.notification');
  const kinds = useTranslations('enums.notificationKind');
  const common = useTranslations('common.relativeTime');
  const textOf = useNotificationText();
  const text = textOf(notification);
  const href = notificationHref(notification);
  const unread = notification.readAt === null;
  const now = useNow();
  const age = relativeTime(notification.createdAt, now);
  const { icon: KindIcon, tone } = KIND[notification.kind];
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="label-mono text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1">
          {unread ? <span aria-hidden="true" className="bg-electric size-2 shrink-0" /> : null}
          <KindIcon aria-hidden="true" className={cn('size-3.5 shrink-0', tone)} />
          <span className="text-heading">{kinds(notification.kind)}</span>
          <span aria-hidden="true" className="text-muted-foreground/50">
            /
          </span>
          <time dateTime={notification.createdAt}>
            {age.unit === 'justNow' ? common('justNow') : common(age.unit, { count: age.count })}
          </time>
          {unread ? (
            <>
              <span aria-hidden="true" className="text-muted-foreground/50">
                /
              </span>
              <span className="text-electric-foreground">{t('new')}</span>
            </>
          ) : null}
        </p>
        {href === null ? (
          <p className={cn('text-sm', unread ? 'text-heading font-medium' : 'text-foreground')}>
            {text}
          </p>
        ) : (
          <Link
            href={href}
            onClick={() => {
              if (unread) {
                onRead(notification.id);
              }
            }}
            className={cn(
              'focus-visible:ring-ring w-fit rounded-sm text-sm underline-offset-2 outline-none hover:underline focus-visible:ring-2',
              unread ? 'text-heading font-medium' : 'text-foreground',
            )}
          >
            {text}
          </Link>
        )}
      </div>
      {unread ? (
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 max-sm:size-11 max-sm:px-0"
          disabled={busy}
          onClick={() => {
            onRead(notification.id);
          }}
        >
          <CheckIcon aria-hidden="true" />
          <span className="max-sm:sr-only">{t('markRead')}</span>
        </Button>
      ) : null}
    </li>
  );
}
