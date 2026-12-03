import { epochDay } from '../dates.js';
import kazakhstan from './kazakhstan.json' with { type: 'json' };
import kyrgyzstan from './kyrgyzstan.json' with { type: 'json' };
import tajikistan from './tajikistan.json' with { type: 'json' };
import type { HolidayCalendar } from './types.js';
import uzbekistan from './uzbekistan.json' with { type: 'json' };

export type {
  HolidayCalendar,
  HolidayDate,
  HolidaySource,
  HolidayWindow,
  HolidayYear,
} from './types.js';

/** The borrowers whose public holidays the business-day counts leave out. */
export const HOLIDAY_CALENDARS: readonly HolidayCalendar[] = [
  uzbekistan,
  kazakhstan,
  kyrgyzstan,
  tajikistan,
];

interface Pending {
  readonly name: string;
  readonly from: number;
  readonly to: number;
}

interface Prepared {
  readonly country: string;
  readonly daysOff: ReadonlySet<number>;
  readonly workingDays: ReadonlySet<number>;
  readonly pending: readonly Pending[];
  /** Day numbers covered: from 1 January of the first year to the last year's `through`. */
  readonly from: number;
  readonly through: number;
}

function key(country: string): string {
  return country.trim().toLowerCase();
}

function prepare(calendar: HolidayCalendar): Prepared | null {
  const first = calendar.years[0];
  let through: number | null = null;
  const daysOff = new Set<number>();
  const workingDays = new Set<number>();
  const pending: Pending[] = [];
  for (const year of calendar.years) {
    // A year stops the calendar where it is not complete: what follows is not covered.
    if (through !== null && through !== (epochDay(`${String(year.year)}-01-01`) ?? 0) - 1) {
      break;
    }
    for (const entry of year.daysOff) {
      daysOff.add(epochDay(entry.date) ?? Number.NaN);
    }
    for (const entry of year.workingDays) {
      workingDays.add(epochDay(entry.date) ?? Number.NaN);
    }
    for (const window of year.pending ?? []) {
      const [start, end] = [epochDay(window.from), epochDay(window.to)];
      if (start !== null && end !== null) {
        pending.push({ name: window.name, from: start, to: end });
      }
    }
    through = epochDay(year.through);
  }
  const from = first === undefined ? null : epochDay(`${String(first.year)}-01-01`);
  return from === null || through === null
    ? null
    : { country: calendar.country, daysOff, workingDays, pending, from, through };
}

const BY_NAME = new Map<string, Prepared>();
for (const calendar of HOLIDAY_CALENDARS) {
  const prepared = prepare(calendar);
  if (prepared !== null) {
    for (const name of [calendar.country, ...calendar.aliases]) {
      BY_NAME.set(key(name), prepared);
    }
  }
}

export interface BusinessDayCount {
  readonly businessDays: number;
  /** Official days off that fell on a weekday in the period and were left out. */
  readonly holidays: number;
  /** Saturdays and Sundays in the period declared working days, and counted. */
  readonly workingWeekends: number;
  /** The calendar applied; null when the borrower has none covering every day of the period. */
  readonly calendar: string | null;
  /**
   * Days off not dated yet that may fall in the period (a holiday announced
   * days before it, a decree not issued): not counted, so the count can be
   * too high by them.
   */
  readonly pending: readonly string[];
}

/**
 * Business days after `start` up to and including `end` for a borrower:
 * Monday to Friday, less the borrower's official days off, plus weekend days
 * it declared working, and the days off not dated yet that may fall in it.
 * Without a calendar covering every day of the period
 * (another country, a year not yet sourced) only weekends are left out, as
 * before calendars: the count can then only be too high, and `calendar` is
 * null so the result can say so. Null for dates that are not dates.
 */
export function businessDaysFor(
  country: string | null,
  start: string,
  end: string,
): BusinessDayCount | null {
  const [from, to] = [epochDay(start), epochDay(end)];
  if (from === null || to === null) {
    return null;
  }
  const found = country === null ? undefined : BY_NAME.get(key(country));
  const calendar =
    found !== undefined && from + 1 >= found.from && to <= found.through ? found : null;
  let businessDays = 0;
  let holidays = 0;
  let workingWeekends = 0;
  for (let day = from + 1; day <= to; day += 1) {
    // 1970-01-01 was a Thursday: (day + 4) % 7 is 0 on Sundays.
    const weekday = (((day + 4) % 7) + 7) % 7;
    const weekend = weekday === 0 || weekday === 6;
    if (weekend) {
      if (calendar?.workingDays.has(day) === true) {
        workingWeekends += 1;
        businessDays += 1;
      }
    } else if (calendar?.daysOff.has(day) === true) {
      holidays += 1;
    } else {
      businessDays += 1;
    }
  }
  const pending = (calendar?.pending ?? [])
    .filter((window) => window.from <= to && window.to >= from + 1)
    .map((window) => window.name);
  return {
    businessDays,
    holidays,
    workingWeekends,
    calendar: calendar?.country ?? null,
    pending: [...new Set(pending)],
  };
}
