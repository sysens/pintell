'use client';

import { Button, EmptyState, ErrorState, Skeleton, Switch } from '@pintell/ui';
import { BellIcon, CheckCheckIcon } from 'lucide-react';
import { useLocale, useTimeZone, useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { useApiErrorMessage } from '@/lib/api/browser';
import { useMarkRead, useNotificationFeed } from '@/lib/alerts/queries';
import { formatInstant } from '@/lib/format/dates';
import { useNow } from '@/lib/format/use-now';

import { groupByDay, type DayGroup } from './notification-days';
import { NotificationItem } from './notification-item';

/** The notification feed, newest first and grouped by day, with "mark read" and "mark all read". */
export function NotificationList() {
  const t = useTranslations('webAlerts.notifications');
  const common = useTranslations('common.action');
  const locale = useLocale();
  const timeZone = useTimeZone() ?? 'Asia/Tashkent';
  const describe = useApiErrorMessage();
  const switchId = useId();
  const now = useNow();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const feed = useNotificationFeed(unreadOnly);
  const markRead = useMarkRead();
  const items = feed.data?.pages.flatMap((page) => page.items) ?? [];
  const unreadCount = feed.data?.pages[0]?.unreadCount ?? 0;
  const groups = groupByDay(items, now, timeZone);
  const heading = (group: DayGroup<(typeof items)[number]>): string =>
    group.label === 'earlier' ? formatInstant(group.at, locale, timeZone).date : t(group.label);

  return (
    <div className="flex flex-col gap-5">
      <div className="bg-card flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
        <div className="flex min-h-11 items-center gap-2.5 sm:min-h-0">
          <Switch id={switchId} checked={unreadOnly} onCheckedChange={setUnreadOnly} />
          <label htmlFor={switchId} className="text-sm font-medium">
            {t('unreadOnly')}
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" className="text-muted-foreground text-xs tabular-nums">
            {t('unreadCount', { count: unreadCount })}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="max-sm:h-11"
            disabled={unreadCount === 0 || markRead.isPending}
            onClick={() => {
              markRead.mutate({ all: true });
            }}
          >
            <CheckCheckIcon aria-hidden="true" />
            {t('markAll')}
          </Button>
        </div>
      </div>
      {markRead.error === null ? null : (
        <p role="alert" className="text-destructive-foreground text-sm">
          {describe(markRead.error)}
        </p>
      )}
      {feed.data === undefined ? (
        feed.error === null ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-40 w-full rounded-lg" />
          </div>
        ) : (
          <ErrorState
            title={t('loadFailed')}
            description={describe(feed.error)}
            retryLabel={common('retry')}
            onRetry={() => void feed.refetch()}
          />
        )
      ) : items.length === 0 ? (
        <EmptyState
          icon={<BellIcon />}
          title={unreadOnly ? t('noUnread') : t('emptyTitle')}
          description={t('emptyBody')}
        />
      ) : (
        groups.map((group) => (
          <section
            key={group.day}
            aria-labelledby={`day-${group.day}`}
            className="flex flex-col gap-2"
          >
            <h2
              id={`day-${group.day}`}
              className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase"
            >
              {heading(group)}
            </h2>
            <ul className="bg-card divide-y overflow-hidden rounded-lg border">
              {group.items.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  busy={markRead.isPending}
                  onRead={(id) => {
                    markRead.mutate({ ids: [id] });
                  }}
                />
              ))}
            </ul>
          </section>
        ))
      )}
      {feed.hasNextPage ? (
        <Button
          variant="outline"
          className="self-center max-sm:h-11"
          disabled={feed.isFetchingNextPage}
          onClick={() => void feed.fetchNextPage()}
        >
          {t('more')}
        </Button>
      ) : null}
    </div>
  );
}
