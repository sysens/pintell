const MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

/** `YYYY-MM-DD`, or null when the parts do not name a real calendar day (31 Feb). */
export function isoDate(year: number, month: number, day: number): string | null {
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  probe.setUTCFullYear(year);
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

type DateReader = (match: RegExpExecArray) => string | null;

/**
 * The formats upstream dates arrive in, tried in order. Day-first before
 * month-first on purpose: that is the legacy order, and every slashed date the
 * banks publish is day-first.
 */
const DATE_FORMATS: readonly (readonly [RegExp, DateReader])[] = [
  // World Bank `noticedate`: "28-Jul-2026".
  [/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/u, (m) => monthNameDate(m[3], m[2], m[1])],
  [/^(\d{4})-(\d{1,2})-(\d{1,2})$/u, (m) => numericDate(m[1], m[2], m[3])],
  [/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/u, (m) => numericDate(m[3], m[2], m[1])],
  [/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/u, (m) => numericDate(m[3], m[1], m[2])],
];

function monthNameDate(
  year: string | undefined,
  month: string | undefined,
  day: string | undefined,
): string | null {
  const monthNumber = MONTHS[(month ?? '').toLowerCase()];
  if (monthNumber === undefined) {
    return null;
  }
  return isoDate(Number(year), monthNumber, Number(day));
}

function numericDate(
  year: string | undefined,
  month: string | undefined,
  day: string | undefined,
): string | null {
  return isoDate(Number(year), Number(month), Number(day));
}

/**
 * A calendar date (`YYYY-MM-DD`) out of any of the formats the banks use, or
 * null. An ISO timestamp in a date field is tolerated and read as the calendar
 * date it is written in.
 */
export function parseCalendarDate(raw: string): string | null {
  const text = raw.trim();
  if (text === '') {
    return null;
  }
  if (text.includes('T')) {
    return parseIsoDateTime(text)?.calendarDate ?? null;
  }
  for (const [pattern, read] of DATE_FORMATS) {
    const match = pattern.exec(text);
    const date = match === null ? null : read(match);
    if (date !== null) {
      return date;
    }
  }
  return null;
}

const ISO_DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*([Zz]|[+-]\d{2}(?::?\d{2})?)?$/u;

interface ParsedDateTime {
  readonly calendarDate: string;
  readonly instant: Date;
}

function parseIsoDateTime(text: string): ParsedDateTime | null {
  const match = ISO_DATE_TIME.exec(text);
  if (match === null) {
    return null;
  }
  const [, year, month, day, hour, minute, second, fraction, zone] = match;
  const calendarDate = numericDate(year, month, day);
  const hours = Number(hour ?? 0);
  const minutes = Number(minute ?? 0);
  const seconds = Number(second ?? 0);
  if (calendarDate === null || hours > 23 || minutes > 59 || seconds > 59) {
    return null;
  }
  const millis = Math.floor(Number(`0.${fraction ?? '0'}`) * 1000);
  const wallClock = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    hours,
    minutes,
    seconds,
    millis,
  );
  const offsetMinutes = zoneOffsetMinutes(zone);
  if (offsetMinutes === null) {
    return null;
  }
  return { calendarDate, instant: new Date(wallClock - offsetMinutes * 60_000) };
}

/** Minutes east of UTC. No designator means UTC: that is how the banks publish. */
function zoneOffsetMinutes(zone: string | undefined): number | null {
  if (zone === undefined || zone.toUpperCase() === 'Z') {
    return 0;
  }
  const digits = zone.slice(1).replace(':', '');
  const hours = Number(digits.slice(0, 2));
  const minutes = digits.length > 2 ? Number(digits.slice(2)) : 0;
  if (hours > 23 || minutes > 59) {
    return null;
  }
  const magnitude = hours * 60 + minutes;
  return zone.startsWith('-') ? -magnitude : magnitude;
}

/**
 * A UTC instant (ISO 8601) out of an upstream timestamp such as
 * `2026-08-12T00:00:00Z`. A value without a zone is taken as UTC; a bare date
 * in one of the date formats becomes its midnight UTC. Null when unreadable.
 */
export function parseInstant(raw: string): string | null {
  const text = raw.trim();
  if (text === '') {
    return null;
  }
  const parsed = parseIsoDateTime(text);
  if (parsed !== null) {
    return parsed.instant.toISOString();
  }
  const date = parseCalendarDate(text);
  return date === null ? null : `${date}T00:00:00.000Z`;
}

/** `dd/mm/yyyy` found anywhere in the text (ECEPP prints "10/09/2026 09:00"). */
export function parseDaySlashDate(raw: string): string | null {
  const match = /(\d{2})\/(\d{2})\/(\d{4})/u.exec(raw);
  if (match === null) {
    return null;
  }
  return numericDate(match[3], match[2], match[1]);
}
