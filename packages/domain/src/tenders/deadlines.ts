import { TZDate } from '@date-fns/tz';
import type { DeadlinePrecision, NoticeSource } from '@pintell/contracts';

import { COUNTRY_TIME_ZONES, MULTI_ZONE_COUNTRIES, SOURCE_TIME_ZONES } from './deadline-zones.js';
import { foldAccents } from './text.js';

/**
 * Turns a notice's deadline into one instant.
 *
 * Upstream publishes two halves, neither enough alone: a calendar date and a
 * free-text wall clock ("17:00") with no zone. "17:00" is local to whoever
 * published the notice, so reading it as UTC is wrong by up to twelve hours —
 * and a countdown that says "5 hours left" after submission closed sends someone
 * to prepare a bid they can no longer file.
 */

/** A calendar date as the publisher printed it. Never derived through a zone. */
export interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export interface LocalClock {
  readonly hour: number;
  readonly minute: number;
}

export interface DeadlineInput {
  readonly date: CalendarDate | null;
  /** Upstream's free-text clock (`17:00`, `5:00 PM`, `1700 hours`, `17h00`). */
  readonly time?: string | null;
  /** Primary country of the notice, in the publisher's spelling. */
  readonly country?: string | null;
  readonly source?: NoticeSource | null;
  /**
   * An IANA zone the publisher states outright (an operator entering the
   * notice by hand); it wins over the source's and the country's zone.
   */
  readonly timeZone?: string | null;
}

export interface ResolvedDeadline {
  /** The instant stored in `deadline_at` and counted down to. */
  readonly instant: Date;
  /** The published calendar date, `YYYY-MM-DD`. */
  readonly date: string;
  /** The published wall clock as `HH:mm`; null when the notice gave none. */
  readonly localTime: string | null;
  /** IANA zone the clock was read in; null when no zone could be established. */
  readonly timeZone: string | null;
  readonly precision: DeadlinePrecision;
}

const CALENDAR_DATE_RE = /^\s*(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?![\d])/;

/**
 * Reads the leading `YYYY-MM-DD` (or `YYYY/MM/DD`) of an upstream value as a
 * calendar date. The printed date is taken as is: the World Bank writes
 * midnight UTC, and converting that through any other zone names the day
 * before — the legacy "card says today, countdown says tomorrow" bug (D67).
 */
export function parseCalendarDate(value: string | null | undefined): CalendarDate | null {
  const match = CALENDAR_DATE_RE.exec(value ?? '');
  if (match === null) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  const valid =
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day;
  return valid ? { year, month, day } : null;
}

export function formatCalendarDate(date: CalendarDate): string {
  return `${String(date.year).padStart(4, '0')}-${pad(date.month)}-${pad(date.day)}`;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

const MERIDIEM = String.raw`(?:\s*(?<meridiem>[ap])\.?\s*m\b\.?)?`;

/**
 * Clock shapes in the order they are trusted. A colon (or the French `h`) is
 * unambiguous; a dot is accepted only when it is not part of a dotted date, so
 * "11.08.2026 17:00" no longer reads as 11:08 as the legacy single pattern did.
 * The first shape that matches decides: an impossible clock is not retried
 * against a looser shape.
 */
const CLOCK_PATTERNS: readonly RegExp[] = [
  new RegExp(String.raw`(?<!\d)(?<hour>\d{1,2})\s*[:hH]\s*(?<minute>\d{2})(?!\d)${MERIDIEM}`, 'i'),
  new RegExp(String.raw`(?<![\d.])(?<hour>\d{1,2})\.(?<minute>\d{2})(?![.\d])${MERIDIEM}`, 'i'),
  /^\s*(?<hour>\d{2})(?<minute>\d{2})\s*(?:h(?:ou)?rs?\.?)?\s*$/i,
  new RegExp(String.raw`(?<!\d)(?<hour>\d{1,2})\s*(?:(?<meridiem>[ap])\.?\s*m\b\.?|h\b)`, 'i'),
];

/** Reads upstream's free-text clock; null when it carries none or an impossible one. */
export function parseLocalTime(raw: string | null | undefined): LocalClock | null {
  const text = raw?.trim() ?? '';
  if (text === '') {
    return null;
  }
  for (const pattern of CLOCK_PATTERNS) {
    const groups = pattern.exec(text)?.groups;
    if (groups === undefined) {
      continue;
    }
    let hour = Number(groups.hour);
    const minute = Number(groups.minute ?? '0');
    const meridiem = groups.meridiem?.toLowerCase();
    // 12 AM is 00:00 and 12 PM is 12:00: the pair a naive "add 12" rule gets
    // wrong in both directions. A 24-hour clock with a stray PM is left as is.
    if (meridiem === 'p' && hour < 12) {
      hour += 12;
    } else if (meridiem === 'a' && hour === 12) {
      hour = 0;
    }
    const valid = hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
    return valid ? { hour, minute } : null;
  }
  return null;
}

export function formatLocalClock(clock: LocalClock): string {
  return `${pad(clock.hour)}:${pad(clock.minute)}`;
}

function countryKey(country: string): string {
  return foldAccents(country).replace(/[‘’`]/g, "'").replace(/\s+/g, ' ').trim();
}

/** `{ zone, approximate }` for a country, or null when it is not in the tables. */
export function timeZoneForCountry(
  country: string | null | undefined,
): { readonly zone: string; readonly approximate: boolean } | null {
  const key = countryKey(country ?? '');
  if (key === '') {
    return null;
  }
  const exact = COUNTRY_TIME_ZONES[key];
  if (exact !== undefined) {
    return { zone: exact, approximate: false };
  }
  const guessed = MULTI_ZONE_COUNTRIES[key];
  return guessed === undefined ? null : { zone: guessed, approximate: true };
}

/** The zone a source pins every deadline to, or null when it is per country. */
export function zoneForSource(source: NoticeSource | null | undefined): string | null {
  return source ? (SOURCE_TIME_ZONES[source] ?? null) : null;
}

const END_OF_DAY: LocalClock = { hour: 23, minute: 59 };

function instantIn(date: CalendarDate, clock: LocalClock, zone: string): Date {
  const local = new TZDate(date.year, date.month - 1, date.day, clock.hour, clock.minute, zone);
  const epoch = local.getTime();
  if (Number.isNaN(epoch)) {
    throw new Error(`Time zone "${zone}" is not known to this runtime`);
  }
  return new Date(epoch);
}

/**
 * Resolves the instant to store; null only when there is no date at all.
 *
 * - The zone is the one the notice states, else the source's when it pins one
 *   (ADB, EBRD), else the country's; multi-zone countries use the capital's
 *   zone and say so.
 * - No published clock means the whole day is still open: the deadline is the
 *   end of it in the notice's zone, not midnight, which would cut the last day.
 * - An unknown country falls back to the end of the day in UTC. That is a guess
 *   and deliberately the late one: for the zones this product serves it lands
 *   after the real deadline, so the error shows a closed tender as briefly open
 *   rather than hiding an open one. `precision` tells the UI not to count down.
 */
export function resolveDeadline(input: DeadlineInput): ResolvedDeadline | null {
  if (input.date === null) {
    return null;
  }
  const clock = parseLocalTime(input.time);
  const localTime = clock === null ? null : formatLocalClock(clock);
  const date = formatCalendarDate(input.date);

  const statedZone = input.timeZone ?? zoneForSource(input.source);
  const looked = statedZone === null ? timeZoneForCountry(input.country) : null;
  const zone = statedZone ?? looked?.zone ?? null;
  if (zone === null) {
    return {
      instant: instantIn(input.date, END_OF_DAY, 'UTC'),
      date,
      localTime,
      timeZone: null,
      precision: 'end_of_day_utc',
    };
  }
  return {
    instant: instantIn(input.date, clock ?? END_OF_DAY, zone),
    date,
    localTime,
    timeZone: zone,
    precision: looked?.approximate === true ? 'approximate_zone' : 'exact',
  };
}
