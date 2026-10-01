'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import {
  formatCalendarDate,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPeriod,
  splitDuration,
} from './format';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Formatting helpers bound to the interface language. */
export function useFormat() {
  const locale = useLocale();
  const tRelative = useTranslations('common.relativeTime');
  const tDuration = useTranslations('consoleLayout.duration');
  return useMemo(
    () => ({
      number: (value: number) => formatNumber(value, locale),
      date: (iso: string) => formatDate(iso, locale),
      dateTime: (iso: string) => formatDateTime(iso, locale),
      calendarDate: (isoDate: string) => formatCalendarDate(isoDate, locale),
      period: (period: string) => formatPeriod(period, locale),
      /** "5 minutes ago", relative to `now` (pass the render's clock, not Date.now()). */
      relative: (iso: string, now: number) => {
        const elapsed = Math.max(0, now - Date.parse(iso));
        if (elapsed < MINUTE) {
          return tRelative('justNow');
        }
        if (elapsed < HOUR) {
          return tRelative('minutesAgo', { count: Math.floor(elapsed / MINUTE) });
        }
        if (elapsed < DAY) {
          return tRelative('hoursAgo', { count: Math.floor(elapsed / HOUR) });
        }
        return tRelative('daysAgo', { count: Math.floor(elapsed / DAY) });
      },
      duration: (totalSeconds: number) => {
        const { hours, minutes, seconds } = splitDuration(totalSeconds);
        if (hours > 0) {
          return tDuration('hours', { hours, minutes });
        }
        if (minutes > 0) {
          return tDuration('minutes', { minutes, seconds });
        }
        return tDuration('seconds', { seconds });
      },
    }),
    [locale, tRelative, tDuration],
  );
}

export type Formatters = ReturnType<typeof useFormat>;
