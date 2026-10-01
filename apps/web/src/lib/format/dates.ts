import { INTL_LOCALE_TAGS, uzMonthName, type Locale } from '@pintell/i18n';

/**
 * Date formatting with explicit time zones. Uzbek month names come from the
 * i18n package: browsers ship none, and `Intl` would print "2026 M09 24",
 * which would also differ between server and browser output.
 */

interface DateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function partsIn(instant: Date, timeZone: string): DateParts {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const value = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(formatter.formatToParts(instant).find((part) => part.type === type)?.value ?? '0');
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour: value('hour'),
    minute: value('minute'),
  };
}

function formatDay(parts: Pick<DateParts, 'year' | 'month' | 'day'>, locale: Locale): string {
  if (locale === 'uz') {
    return `${String(parts.day)}-${uzMonthName(parts.month - 1)} ${String(parts.year)}-yil`;
  }
  return new Intl.DateTimeFormat(INTL_LOCALE_TAGS[locale], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.UTC(parts.year, parts.month - 1, parts.day));
}

/** A calendar date (`2026-09-24`) exactly as published, never shifted by a time zone. */
export function formatCalendarDate(isoDate: string, locale: Locale): string {
  const match = ISO_DATE.exec(isoDate);
  if (match === null) {
    return isoDate;
  }
  return formatDay(
    { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) },
    locale,
  );
}

export interface FormattedInstant {
  date: string;
  /** 24-hour `HH:mm`. */
  time: string;
}

/** An instant as the wall clock in `timeZone` shows it. */
export function formatInstant(iso: string, locale: Locale, timeZone: string): FormattedInstant {
  const parts = partsIn(new Date(iso), timeZone);
  const time = `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
  return { date: formatDay(parts, locale), time };
}

/** `Asia/Tashkent` → `Tashkent`, `America/Argentina/Buenos_Aires` → `Buenos Aires`. */
export function zoneCity(timeZone: string): string {
  return (timeZone.split('/').at(-1) ?? timeZone).replace(/_/g, ' ');
}

export type RelativeUnit = 'justNow' | 'minutesAgo' | 'hoursAgo' | 'daysAgo';

/** The largest whole unit between `iso` and `now`, for `common.relativeTime.*` messages. */
export function relativeTime(iso: string, now: number): { unit: RelativeUnit; count: number } {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) {
    return { unit: 'justNow', count: 0 };
  }
  if (minutes < 60) {
    return { unit: 'minutesAgo', count: minutes };
  }
  const hours = Math.floor(minutes / 60);
  return hours < 48
    ? { unit: 'hoursAgo', count: hours }
    : { unit: 'daysAgo', count: Math.floor(hours / 24) };
}
