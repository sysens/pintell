import { describe, expect, it } from 'vitest';

import { notice } from '../__fixtures__/inputs.js';
import { epochDay } from '../dates.js';
import { submissionPeriod } from '../notice-period.js';
import { businessDaysFor, HOLIDAY_CALENDARS } from './index.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function weekday(date: string): number {
  return ((((epochDay(date) ?? 0) + 4) % 7) + 7) % 7;
}

describe('holiday calendars as data', () => {
  it('covers the four Central Asian borrowers', () => {
    expect(HOLIDAY_CALENDARS.map((calendar) => calendar.country)).toEqual([
      'Uzbekistan',
      'Kazakhstan',
      'Kyrgyz Republic',
      'Tajikistan',
    ]);
  });

  for (const calendar of HOLIDAY_CALENDARS) {
    it(`keeps ${calendar.country}'s years consecutive, sourced and on the right weekdays`, () => {
      expect(calendar.years.length).toBeGreaterThan(0);
      calendar.years.forEach((year, index) => {
        const previous = calendar.years[index - 1];
        if (previous !== undefined) {
          expect(year.year).toBe(previous.year + 1);
        }
        expect(year.through).toMatch(ISO);
        expect(year.through.slice(0, 4)).toBe(String(year.year));
        expect(year.sources.length).toBeGreaterThan(0);
        for (const source of year.sources) {
          expect(source.url).toMatch(/^https?:\/\//u);
          expect(['official', 'news']).toContain(source.kind);
          expect(source.date === null || ISO.test(source.date)).toBe(true);
        }
        const entries = [...year.daysOff, ...year.workingDays];
        for (const entry of entries) {
          expect(epochDay(entry.date)).not.toBeNull();
          expect(entry.date.slice(0, 4)).toBe(String(year.year));
          expect(entry.date <= year.through).toBe(true);
          expect(entry.sources.length).toBeGreaterThan(0);
          for (const cited of entry.sources) {
            expect(year.sources[cited]).toBeDefined();
          }
        }
        // A day off on a weekend changes nothing; a working day on a weekday is no transfer.
        expect(year.daysOff.filter((entry) => [0, 6].includes(weekday(entry.date)))).toEqual([]);
        expect(year.workingDays.filter((entry) => ![0, 6].includes(weekday(entry.date)))).toEqual(
          [],
        );
        const dates = year.daysOff.map((entry) => entry.date);
        expect(dates).toEqual([...new Set(dates)].sort());
        // A day off not dated yet lies inside its year, as a window with a reason.
        for (const window of year.pending ?? []) {
          expect(window.from).toMatch(ISO);
          expect(window.to).toMatch(ISO);
          expect(window.from <= window.to).toBe(true);
          expect([window.from.slice(0, 4), window.to.slice(0, 4)]).toEqual([
            String(year.year),
            String(year.year),
          ]);
          expect(window.name.trim()).not.toBe('');
          expect(window.basis.trim()).not.toBe('');
        }
      });
    });
  }
});

describe('business days with the borrower’s holidays', () => {
  it('leaves out Ramazon hayiti and the Navruz day off (Uzbekistan, March 2026)', () => {
    // Ten weekdays from 16 to 27 March; 20 March is the Eid, 23 March Navruz carried over from Saturday.
    expect(businessDaysFor('Uzbekistan', '2026-03-13', '2026-03-27')).toEqual({
      businessDays: 8,
      holidays: 2,
      workingWeekends: 0,
      calendar: 'Uzbekistan',
      pending: [],
    });
  });

  it('counts a Saturday declared a working day (Uzbekistan, 12 December 2026)', () => {
    expect(businessDaysFor('Uzbekistan', '2026-12-07', '2026-12-14')).toEqual({
      businessDays: 5,
      holidays: 1,
      workingWeekends: 1,
      calendar: 'Uzbekistan',
      pending: [],
    });
  });

  it('keeps weekends only, and says so, for a borrower or dates without a calendar', () => {
    expect(businessDaysFor('Armenia', '2026-03-13', '2026-03-27')).toEqual({
      businessDays: 10,
      holidays: 0,
      workingWeekends: 0,
      calendar: null,
      pending: [],
    });
    expect(businessDaysFor('Uzbekistan', '2017-03-13', '2017-03-27')?.calendar).toBeNull();
    // Past the last day a calendar is complete for: the whole period goes uncounted.
    const last = HOLIDAY_CALENDARS[0]?.years.at(-1)?.through ?? '';
    const after = new Date(Date.parse(`${last}T00:00:00Z`) + 10 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    expect(businessDaysFor('Uzbekistan', '2026-11-20', after)?.calendar).toBeNull();
    expect(businessDaysFor(null, '2026-03-13', '2026-03-27')?.calendar).toBeNull();
  });

  it('turns a ten-day expression of interest short over the Eid (submission_period)', () => {
    const eoi = notice({ noticeDate: '2026-03-13', deadlineDate: '2026-03-27' });
    const result = submissionPeriod(eoi);
    expect(result).toMatchObject({ outcome: 'signal', severity: 'low' });
    expect(result.findings[0]?.facts).toMatchObject({
      businessDays: 8,
      calendarDays: 14,
      holidaysCounted: true,
      holidays: 2,
      country: 'Uzbekistan',
    });
    const elsewhere = submissionPeriod({ ...eoi, country: 'Armenia' });
    expect(elsewhere).toMatchObject({
      outcome: 'clear',
      checked: { businessDays: 10, holidaysCounted: false, holidays: 0, country: 'Armenia' },
    });
  });
});
