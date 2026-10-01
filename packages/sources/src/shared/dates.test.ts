import { describe, expect, it } from 'vitest';

import { isoDate, parseCalendarDate, parseDaySlashDate, parseInstant } from './dates.js';

describe('parseCalendarDate', () => {
  it('reads the World Bank noticedate format', () => {
    expect(parseCalendarDate('22-Jul-2026')).toBe('2026-07-22');
    expect(parseCalendarDate('5-sep-2026')).toBe('2026-09-05');
  });

  it('reads ISO dates and tolerates a timestamp in a date field', () => {
    expect(parseCalendarDate('2026-08-12')).toBe('2026-08-12');
    expect(parseCalendarDate('2026-08-12T00:00:00Z')).toBe('2026-08-12');
    // The calendar date as written, not shifted into UTC.
    expect(parseCalendarDate('2026-08-12T01:00:00+05:00')).toBe('2026-08-12');
  });

  it('prefers day-first for slashed dates, then falls back to month-first', () => {
    expect(parseCalendarDate('05/07/2026')).toBe('2026-07-05');
    expect(parseCalendarDate('07/25/2026')).toBe('2026-07-25');
  });

  it('rejects garbage and impossible days instead of guessing', () => {
    expect(parseCalendarDate('not a date')).toBeNull();
    expect(parseCalendarDate('')).toBeNull();
    expect(parseCalendarDate('31-Feb-2026')).toBeNull();
    expect(parseCalendarDate('12-Foo-2026')).toBeNull();
    // A "T" that is not a timestamp: the legacy parser recursed forever here.
    expect(parseCalendarDate('Tomorrow')).toBeNull();
  });
});

describe('parseInstant', () => {
  it('is always a UTC instant', () => {
    expect(parseInstant('2026-08-12T00:00:00Z')).toBe('2026-08-12T00:00:00.000Z');
    expect(parseInstant('2026-08-12T10:30:00+05:00')).toBe('2026-08-12T05:30:00.000Z');
    expect(parseInstant('2026-08-12T10:30')).toBe('2026-08-12T10:30:00.000Z');
  });

  it('takes a bare date as its midnight UTC and refuses the unreadable', () => {
    expect(parseInstant('22-Jul-2026')).toBe('2026-07-22T00:00:00.000Z');
    expect(parseInstant('2026-13-01T00:00:00Z')).toBeNull();
    expect(parseInstant('soon')).toBeNull();
  });
});

describe('parseDaySlashDate / isoDate', () => {
  it('finds dd/mm/yyyy inside surrounding text', () => {
    expect(parseDaySlashDate('10/09/2026 09:00')).toBe('2026-09-10');
    expect(parseDaySlashDate('N/A')).toBeNull();
  });

  it('validates real calendar days, leap years included', () => {
    expect(isoDate(2028, 2, 29)).toBe('2028-02-29');
    expect(isoDate(2026, 2, 29)).toBeNull();
    expect(isoDate(2026, 0, 1)).toBeNull();
  });
});
