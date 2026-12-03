import { describe, expect, it } from 'vitest';

import { notice } from '../__fixtures__/inputs.js';
import { submissionPeriod } from '../notice-period.js';
import { businessDaysFor } from './index.js';

/** 2027: the days already fixed by law or decree count; those not dated yet are named. */
describe('2027 holidays, known and not dated yet', () => {
  it('counts Navruz and the decree No. 646 transfer in Tajikistan (March 2027)', () => {
    // Ten weekdays from 15 to 26 March; 22-26 March off, Saturday 20 March worked instead of 26 March.
    expect(businessDaysFor('Tajikistan', '2027-03-12', '2027-03-26')).toEqual({
      businessDays: 6,
      holidays: 5,
      workingWeekends: 1,
      calendar: 'Tajikistan',
      pending: [],
    });
  });

  it('names the Eid and the decree not dated yet in Uzbekistan, and does not leave them out', () => {
    expect(businessDaysFor('Uzbekistan', '2027-03-01', '2027-03-15')).toEqual({
      businessDays: 9,
      holidays: 1,
      workingWeekends: 0,
      calendar: 'Uzbekistan',
      pending: [
        'Ramazon hayiti (Eid al-Fitr) and any extra day off with it',
        'the 2027 decree on additional days off and transfers',
      ],
    });
  });

  it('names Kurban ait only for a period it may fall in (Kazakhstan, May 2027)', () => {
    expect(businessDaysFor('Kazakhstan', '2027-05-10', '2027-05-20')?.pending).toEqual([
      'Kurban ait (first day)',
    ]);
    expect(businessDaysFor('Kazakhstan', '2027-05-18', '2027-06-01')?.pending).toEqual([]);
  });

  it('counts a period from December 2026 into January 2027 with both years, and says what is not dated', () => {
    const eoi = notice({ noticeDate: '2026-12-15', deadlineDate: '2027-01-11' });
    const result = submissionPeriod(eoi);
    expect(result).toMatchObject({
      outcome: 'clear',
      checked: {
        businessDays: 17,
        holidays: 2,
        holidaysCounted: true,
        holidaysPending: true,
        pendingHolidays: 'the 2027 decree on additional days off and transfers',
      },
    });
  });
});
