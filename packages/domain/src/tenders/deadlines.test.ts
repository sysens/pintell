import { describe, expect, it } from 'vitest';

import { COUNTRY_TIME_ZONES, MULTI_ZONE_COUNTRIES, SOURCE_TIME_ZONES } from './deadline-zones.js';
import {
  formatLocalClock,
  parseCalendarDate,
  parseLocalTime,
  resolveDeadline,
  timeZoneForCountry,
  type CalendarDate,
} from './deadlines.js';

// A wrong deadline is the most damaging bug this site can ship: a countdown
// that shows time left after submission closed sends someone to prepare a bid
// they cannot file. These pin the conversion against table edits.

function day(year: number, month: number, date: number): CalendarDate {
  return { year, month, day: date };
}

function clock(raw: string | null): string | null {
  const parsed = parseLocalTime(raw);
  return parsed === null ? null : formatLocalClock(parsed);
}

describe('parseLocalTime', () => {
  it.each([
    ['17:00', '17:00'],
    ['09:30', '09:30'],
    ['23:45', '23:45'],
    ['17.00', '17:00'],
    ['1700', '17:00'],
    ['1700 hours', '17:00'],
    ['5:00 PM', '17:00'],
    ['5:00 pm', '17:00'],
    ['9:30 AM', '09:30'],
    ['5:00 p.m.', '17:00'],
    ['17h00', '17:00'],
    ['5 PM', '17:00'],
    ['17:00 hrs (local time)', '17:00'],
  ])('reads %s as %s', (raw, expected) => {
    expect(clock(raw)).toBe(expected);
  });

  it('gets the midnight and noon meridiem edges right', () => {
    expect(clock('12:00 AM')).toBe('00:00');
    expect(clock('12:00 PM')).toBe('12:00');
  });

  it.each(['', '   ', 'noon', 'end of day', 'TBA', null])(
    'returns null rather than guessing for %j',
    (raw) => {
      expect(parseLocalTime(raw)).toBeNull();
    },
  );

  it('rejects impossible clock values', () => {
    expect(parseLocalTime('99:99')).toBeNull();
    expect(parseLocalTime('24:00')).toBeNull();
  });

  it('does not read a dotted date as a clock', () => {
    expect(clock('11.08.2026 17:00')).toBe('17:00');
  });
});

describe('parseCalendarDate', () => {
  it('takes the printed date, never converting it through a zone', () => {
    expect(parseCalendarDate('2026-08-28T00:00:00Z')).toEqual(day(2026, 8, 28));
    // Midnight of the 15th in Tashkent is 19:00 on the 14th in UTC; the legacy
    // serializer re-derived the day through UTC and named the 14th.
    expect(parseCalendarDate('2026-08-15T00:00:00+05:00')).toEqual(day(2026, 8, 15));
    expect(parseCalendarDate('2025/06/22')).toEqual(day(2025, 6, 22));
  });

  it('rejects impossible and missing dates', () => {
    expect(parseCalendarDate('2026-02-30')).toBeNull();
    expect(parseCalendarDate('2026-13-01')).toBeNull();
    expect(parseCalendarDate('')).toBeNull();
    expect(parseCalendarDate(null)).toBeNull();
    expect(parseCalendarDate('22/06/2025')).toBeNull();
  });
});

describe('timeZoneForCountry', () => {
  it.each([
    ['Uzbekistan', 'Asia/Tashkent'],
    ['Tajikistan', 'Asia/Dushanbe'],
    ['Kyrgyz Republic', 'Asia/Bishkek'],
    ['Azerbaijan', 'Asia/Baku'],
    ['Armenia', 'Asia/Yerevan'],
    ['Belarus', 'Europe/Minsk'],
    ['Moldova', 'Europe/Chisinau'],
    ['Afghanistan', 'Asia/Kabul'],
  ])('places focus country %s exactly in %s', (country, zone) => {
    expect(timeZoneForCountry(country)).toEqual({ zone, approximate: false });
  });

  it.each(['Russian Federation', 'Mongolia', 'Indonesia'])(
    'flags multi-zone %s as approximate',
    (country) => {
      expect(timeZoneForCountry(country)?.approximate).toBe(true);
    },
  );

  it('treats Kazakhstan as one zone since its 2024 unification on UTC+5', () => {
    expect(timeZoneForCountry('Kazakhstan')).toEqual({ zone: 'Asia/Almaty', approximate: false });
  });

  it('ignores case, padding and accents', () => {
    expect(timeZoneForCountry('  uZbEkIsTaN ')).toEqual({
      zone: 'Asia/Tashkent',
      approximate: false,
    });
    expect(timeZoneForCountry('Türkiye')?.zone).toBe('Europe/Istanbul');
    expect(timeZoneForCountry('Lao People’s Democratic Republic')?.zone).toBe('Asia/Vientiane');
  });

  it('returns null for unknown or empty countries', () => {
    expect(timeZoneForCountry('Atlantis')).toBeNull();
    expect(timeZoneForCountry('')).toBeNull();
    expect(timeZoneForCountry(null)).toBeNull();
  });

  it('names only zones this runtime knows', () => {
    const zones = [
      ...Object.values(COUNTRY_TIME_ZONES),
      ...Object.values(MULTI_ZONE_COUNTRIES),
      ...Object.values(SOURCE_TIME_ZONES),
    ];
    for (const zone of zones) {
      expect(() => new Intl.DateTimeFormat('en', { timeZone: zone }), zone).not.toThrow();
    }
  });
});

describe('resolveDeadline', () => {
  it('converts local time to the right instant', () => {
    // 17:00 in Tashkent (UTC+5) is 12:00 UTC, not 17:00 UTC.
    const resolved = resolveDeadline({
      date: day(2026, 8, 11),
      time: '17:00',
      country: 'Uzbekistan',
    });
    expect(resolved).toEqual({
      instant: new Date('2026-08-11T12:00:00Z'),
      date: '2026-08-11',
      localTime: '17:00',
      timeZone: 'Asia/Tashkent',
      precision: 'exact',
    });
  });

  it('applies daylight saving rather than a fixed offset', () => {
    // Chisinau is UTC+3 in August and UTC+2 in January.
    const summer = resolveDeadline({ date: day(2026, 8, 11), time: '17:00', country: 'Moldova' });
    const winter = resolveDeadline({ date: day(2026, 1, 14), time: '17:00', country: 'Moldova' });
    expect(summer?.instant.toISOString()).toBe('2026-08-11T14:00:00.000Z');
    expect(winter?.instant.toISOString()).toBe('2026-01-14T15:00:00.000Z');
  });

  it('falls to the end of the local day, not midnight, when no time is published', () => {
    const resolved = resolveDeadline({ date: day(2026, 8, 11), time: '', country: 'Uzbekistan' });
    // 23:59 Tashkent = 18:59 UTC on the same date.
    expect(resolved?.instant.toISOString()).toBe('2026-08-11T18:59:00.000Z');
    expect(resolved?.localTime).toBeNull();
    expect(resolved?.precision).toBe('exact');
  });

  it('falls back to end of day UTC for a country off the map, and says so', () => {
    const resolved = resolveDeadline({ date: day(2026, 8, 28), time: '17:00', country: 'Narnia' });
    expect(resolved?.instant.toISOString()).toBe('2026-08-28T23:59:00.000Z');
    expect(resolved?.timeZone).toBeNull();
    expect(resolved?.precision).toBe('end_of_day_utc');
    expect(resolved?.localTime).toBe('17:00');
  });

  it('yields no instant without a date', () => {
    expect(resolveDeadline({ date: null, time: '17:00', country: 'Uzbekistan' })).toBeNull();
  });

  it('resolves a multi-zone country but admits it', () => {
    const resolved = resolveDeadline({
      date: day(2026, 8, 11),
      time: '17:00',
      country: 'Russian Federation',
    });
    expect(resolved?.precision).toBe('approximate_zone');
    expect(resolved?.timeZone).toBe('Europe/Moscow');
    expect(resolved?.instant.toISOString()).toBe('2026-08-11T14:00:00.000Z');
  });

  it('reads Kazakhstan at UTC+5', () => {
    const resolved = resolveDeadline({
      date: day(2026, 8, 11),
      time: '17:00',
      country: 'Kazakhstan',
    });
    expect(resolved?.instant.toISOString()).toBe('2026-08-11T12:00:00.000Z');
  });

  it('lets ADB pin Manila time whatever the country of assignment', () => {
    const resolved = resolveDeadline({
      date: day(2026, 8, 11),
      time: '17:00',
      country: 'Russian Federation',
      source: 'adb',
    });
    expect(resolved?.instant.toISOString()).toBe('2026-08-11T09:00:00.000Z');
    expect(resolved?.timeZone).toBe('Asia/Manila');
    // Stated by the source, so never approximate.
    expect(resolved?.precision).toBe('exact');
  });

  it('lets EBRD pin UK time, with British summer time applied', () => {
    const summer = resolveDeadline({
      date: day(2026, 8, 11),
      time: '12:00',
      country: 'Uzbekistan',
      source: 'ebrd',
    });
    const winter = resolveDeadline({
      date: day(2026, 12, 1),
      time: '12:00',
      country: 'Uzbekistan',
      source: 'ebrd',
    });
    expect(summer?.instant.toISOString()).toBe('2026-08-11T11:00:00.000Z');
    expect(winter?.instant.toISOString()).toBe('2026-12-01T12:00:00.000Z');
  });

  it('keeps the country lookup for the World Bank', () => {
    const resolved = resolveDeadline({
      date: day(2026, 8, 11),
      time: '17:00',
      country: 'Uzbekistan',
      source: 'worldbank',
    });
    expect(resolved?.timeZone).toBe('Asia/Tashkent');
  });

  it('reads the clock in a zone the notice states, over the source and the country', () => {
    const resolved = resolveDeadline({
      date: day(2026, 8, 11),
      time: '17:00',
      country: 'Uzbekistan',
      source: 'adb',
      timeZone: 'Europe/Berlin',
    });
    expect(resolved?.instant.toISOString()).toBe('2026-08-11T15:00:00.000Z');
    expect(resolved?.timeZone).toBe('Europe/Berlin');
    expect(resolved?.precision).toBe('exact');
  });
});
