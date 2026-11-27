import type { JsonValue } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  currentPositions,
  foundEmail,
  partialMonth,
  positionsText,
  projectQuery,
} from './lookup-profile.js';
import type { PeopleDataResult } from './people-data.js';

/** A profile as one provider returns it: positions as `experiences`, the employer under `name`. */
const NESTED: JsonValue = {
  jobTitle: 'Resident Engineer',
  companyName: 'Consult JV',
  experiences: [
    {
      name: 'Consult JV',
      jobTitle: 'Deputy Team Leader /  Resident Engineer',
      description:
        'Project: Rehabilitation of the R34 road, Moldova, financed by EBRD. \n \nProject role: supervision.\n\n\n\nDaily supervision of road works.',
      dateRange: 'Sep 2025 - Present',
      current: true,
      locationName: 'Hincesti, Moldova',
      timePeriod: { startDate: { month: 9, year: 2025 }, endDate: null },
    },
    {
      name: 'Roads Ltd',
      jobTitle: 'Senior Highway Engineer',
      current: false,
      timePeriod: { startDate: { month: 6, year: 2021 }, endDate: { month: 9, year: 2023 } },
    },
  ],
};

function answer(
  overrides: Partial<Extract<PeopleDataResult, { ok: true }>> = {},
): PeopleDataResult {
  return {
    ok: true,
    output: {},
    raw: null,
    provider: 'provider-a',
    verdict: null,
    confirmedBy: null,
    costMicro: 1000,
    callId: 'call-1',
    ...overrides,
  };
}

describe('currentPositions', () => {
  it('reads the positions a profile marks as held now, with their dates and descriptions', () => {
    expect(currentPositions(NESTED)).toEqual([
      {
        title: 'Deputy Team Leader / Resident Engineer',
        employer: 'Consult JV',
        location: 'Hincesti, Moldova',
        startDate: '2025-09',
        description:
          'Project: Rehabilitation of the R34 road, Moldova, financed by EBRD.\n\nProject role: supervision.\n\nDaily supervision of road works.',
      },
    ]);
  });

  it('reads another provider`s names for the same things', () => {
    const flat: JsonValue = {
      positions: [
        {
          title: 'Team Leader',
          company: { name: 'Bridge Co' },
          start_date: '2024-03-01',
          end_date: null,
        },
        { title: 'Engineer', company: 'Old Co', start_date: '2019-01-01', end_date: '2024-02-01' },
        { title: 'Adviser', company_name: 'Ministry', starts_at: 'Jan 2023', ends_at: 'Present' },
      ],
    };
    expect(
      currentPositions(flat).map((entry) => [entry.title, entry.employer, entry.startDate]),
    ).toEqual([
      ['Team Leader', 'Bridge Co', '2024-03'],
      ['Adviser', 'Ministry', '2023-01'],
    ]);
  });

  it('falls back to the head of a profile that lists no dated position', () => {
    expect(currentPositions({ jobTitle: 'Resident Engineer', companyName: 'Consult JV' })).toEqual([
      {
        title: 'Resident Engineer',
        employer: 'Consult JV',
        location: null,
        startDate: null,
        description: null,
      },
    ]);
    expect(
      currentPositions({ currentPosition: { name: 'Consult JV', title: 'Engineer' } })[0],
    ).toMatchObject({ title: 'Engineer', employer: 'Consult JV' });
  });

  it('finds nothing in an answer that names no position, rather than guess', () => {
    const silent: JsonValue[] = [
      null,
      'text',
      [],
      {},
      { experiences: 'many' },
      { experiences: [{ note: 1 }] },
    ];
    for (const raw of silent) {
      expect(currentPositions(raw)).toEqual([]);
    }
    // Undated entries say nothing about now.
    expect(currentPositions({ experiences: [{ title: 'Engineer', company: 'Old Co' }] })).toEqual(
      [],
    );
  });

  it('keeps the first three', () => {
    const many = {
      experiences: Array.from({ length: 5 }, (_, index) => ({
        title: `Role ${index}`,
        company: 'Co',
        current: true,
      })),
    };
    expect(currentPositions(many)).toHaveLength(3);
  });
});

describe('partialMonth', () => {
  it('reads a month where the source gives one and a year where it does not', () => {
    expect(partialMonth({ year: 2025, month: 9 })).toBe('2025-09');
    expect(partialMonth({ year: 2025 })).toBe('2025');
    expect(partialMonth('2025-09-01')).toBe('2025-09');
    expect(partialMonth('Sep 2025')).toBe('2025-09');
    expect(partialMonth('September 2025')).toBe('2025-09');
    expect(partialMonth('2025')).toBe('2025');
    expect(partialMonth(2025)).toBe('2025');
    expect(partialMonth('Present')).toBeNull();
    expect(partialMonth({ year: 25 })).toBeNull();
    expect(partialMonth(null)).toBeNull();
  });
});

describe('what a lookup asks next', () => {
  const positions = currentPositions(NESTED);

  it('puts the positions to a model as text, a fact per line', () => {
    expect(positionsText(positions)).toBe(
      'Deputy Team Leader / Resident Engineer at Consult JV (from 2025-09, Hincesti, Moldova)\nProject: Rehabilitation of the R34 road, Moldova, financed by EBRD.\n\nProject role: supervision.\n\nDaily supervision of road works.',
    );
  });

  it('searches for the work the profile describes, and for nothing where it describes none', () => {
    // The sentence that names the project, without its label or the duties after it.
    expect(projectQuery(positions)).toBe(
      'Rehabilitation of the R34 road, Moldova, financed by EBRD planned completion date',
    );
    const brief: typeof positions = [
      {
        ...positions[0],
        title: null,
        employer: null,
        location: null,
        startDate: null,
        description: 'Team Leader.\nSupervision of the M3 bypass works for the road agency.',
      },
    ];
    expect(projectQuery(brief)).toBe(
      'Team Leader. Supervision of the M3 bypass works for the road agency planned completion date',
    );
    expect(projectQuery(currentPositions({ jobTitle: 'Engineer', companyName: 'Co' }))).toBeNull();
    expect(projectQuery([])).toBeNull();
  });
});

describe('foundEmail', () => {
  it('keeps the address with how its check ended', () => {
    expect(
      foundEmail(answer({ output: { email: 'G.Name@Consult.example' }, verdict: 'valid' })),
    ).toEqual({
      address: 'g.name@consult.example',
      status: 'verified',
      provider: 'provider-a',
      confirmedBy: null,
      // Whether it is the employer's is not this function's to know.
      atEmployer: null,
    });
    expect(
      foundEmail(answer({ output: { email: 'a@b.example' }, confirmedBy: 'provider-c' })),
    ).toMatchObject({ confirmedBy: 'provider-c' });
    expect(
      foundEmail(answer({ output: { email: 'a@b.example' }, verdict: 'invalid' }))?.status,
    ).toBe('invalid');
    expect(
      foundEmail(answer({ output: { email: 'a@b.example' }, verdict: 'unknown' }))?.status,
    ).toBe('unverified');
    expect(foundEmail(answer({ output: { email: 'a@b.example' } }))?.status).toBe('unverified');
  });

  it('takes a miss, a refusal and something that is not an address for nothing found', () => {
    expect(foundEmail(answer({ output: { email: null } }))).toBeNull();
    expect(foundEmail(answer({ output: { email: 'not an address' } }))).toBeNull();
    expect(
      foundEmail({
        ok: false,
        status: 402,
        code: 'insufficient_balance',
        costMicro: 0,
        callId: null,
      }),
    ).toBeNull();
  });
});
