/**
 * Calendar arithmetic on `YYYY-MM-DD` strings, in whole UTC days. The radar
 * compares published calendar dates, never instants, so no zone enters here.
 */
const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Days since 1970-01-01 of a valid `YYYY-MM-DD`; null for anything else. */
export function epochDay(date: string | null | undefined): number | null {
  const match = ISO_DATE.exec((date ?? '').slice(0, 10));
  if (match === null) {
    return null;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, day);
  const probe = new Date(time);
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }
  return time / DAY_MS;
}

export function isoFromEpochDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Calendar days from `start` to `end`; negative when `end` comes first. */
export function daysBetween(start: string, end: string): number | null {
  const [from, to] = [epochDay(start), epochDay(end)];
  return from === null || to === null ? null : to - from;
}

/**
 * Business days after `start` up to and including `end`, counting Monday to
 * Friday. Public holidays are not deducted, so the count can only be too
 * high: a period reported short is short at least by this much. The radar
 * counts with the borrower's holidays where it has them (holidays/).
 */
export function businessDaysBetween(start: string, end: string): number | null {
  const [from, to] = [epochDay(start), epochDay(end)];
  if (from === null || to === null) {
    return null;
  }
  let count = 0;
  for (let day = from + 1; day <= to; day += 1) {
    // 1970-01-01 was a Thursday: (day + 4) % 7 is 0 on Sundays.
    const weekday = (((day + 4) % 7) + 7) % 7;
    if (weekday !== 0 && weekday !== 6) {
      count += 1;
    }
  }
  return count;
}

/** Fractional months from `start` to `end` (30-day months for the remainder). */
export function monthsBetween(start: string, end: string): number | null {
  const [a, b] = [ISO_DATE.exec(start), ISO_DATE.exec(end)];
  if (a === null || b === null || epochDay(start) === null || epochDay(end) === null) {
    return null;
  }
  const months = (Number(b[1]) - Number(a[1])) * 12 + (Number(b[2]) - Number(a[2]));
  return months + (Number(b[3]) - Number(a[3])) / 30;
}

/**
 * The same day `years` earlier or later; 29 February becomes 28 February in a
 * non-leap year rather than an invalid date (TenderRadar stopped on it).
 */
export function shiftYears(date: string, years: number): string | null {
  const match = ISO_DATE.exec(date);
  if (match === null || epochDay(date) === null) {
    return null;
  }
  const year = Number(match[1]) + years;
  const month = Number(match[2]);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(Number(match[3]), lastDay);
  return `${String(year).padStart(4, '0')}-${match[2]}-${String(day).padStart(2, '0')}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `2027-06-30` as an ISR prints it, `30-Jun-2027`, so it can be highlighted. */
export function printedDate(iso: string): string {
  const [year = '', month = '', day = ''] = iso.split('-');
  return `${day}-${MONTHS[Number(month) - 1] ?? ''}-${year}`;
}
