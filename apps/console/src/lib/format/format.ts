import { INTL_LOCALE_TAGS, uzMonthName, type Locale } from '@pintell/i18n';

/**
 * Locale-aware formatting for operator screens. Instants are shown in the browser's time
 * zone; calendar dates (`YYYY-MM-DD`) and periods (`YYYY-MM`) are zone-free and formatted
 * in UTC so they never shift by a day. Uzbek month names come from @pintell/i18n because
 * browsers ship none (`Intl` renders "2026 M07 30").
 */

const numberFormats = new Map<Locale, Intl.NumberFormat>();

function tags(locale: Locale): string[] {
  return [...INTL_LOCALE_TAGS[locale]];
}

export function formatNumber(value: number, locale: Locale): string {
  let format = numberFormats.get(locale);
  if (format === undefined) {
    format = new Intl.NumberFormat(tags(locale), { maximumFractionDigits: 2 });
    numberFormats.set(locale, format);
  }
  return format.format(value);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function dayMonthYear(date: Date, locale: Locale, utc: boolean): string {
  if (locale === 'uz') {
    const day = utc ? date.getUTCDate() : date.getDate();
    const month = utc ? date.getUTCMonth() : date.getMonth();
    const year = utc ? date.getUTCFullYear() : date.getFullYear();
    return `${String(day)} ${uzMonthName(month, 'short')} ${String(year)}`;
  }
  return new Intl.DateTimeFormat(tags(locale), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(utc ? { timeZone: 'UTC' } : {}),
  }).format(date);
}

/** `14:05` (or `14:05:09` with seconds), 24-hour in every locale. */
export function formatTime(value: string | number, withSeconds = false): string {
  const date = new Date(value);
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return withSeconds ? `${time}:${pad(date.getSeconds())}` : time;
}

/** An instant as a date in the browser's zone. */
export function formatDate(iso: string, locale: Locale): string {
  return dayMonthYear(new Date(iso), locale, false);
}

/** An instant as date and time in the browser's zone. */
export function formatDateTime(iso: string, locale: Locale): string {
  return `${formatDate(iso, locale)}, ${formatTime(iso)}`;
}

/** A calendar date (`YYYY-MM-DD`), which has no zone. */
export function formatCalendarDate(isoDate: string, locale: Locale): string {
  return dayMonthYear(new Date(`${isoDate}T00:00:00Z`), locale, true);
}

/** A usage period (`YYYY-MM`) as "Jul 2026". */
export function formatPeriod(period: string, locale: Locale): string {
  const date = new Date(`${period}-01T00:00:00Z`);
  if (locale === 'uz') {
    return `${uzMonthName(date.getUTCMonth(), 'long')} ${String(date.getUTCFullYear())}`;
  }
  return new Intl.DateTimeFormat(tags(locale), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** Whole seconds split for duration messages. */
export function splitDuration(totalSeconds: number): {
  hours: number;
  minutes: number;
  seconds: number;
} {
  const whole = Math.max(0, Math.round(totalSeconds));
  return {
    hours: Math.floor(whole / 3600),
    minutes: Math.floor((whole % 3600) / 60),
    seconds: whole % 60,
  };
}
