import { EMPTY_POSITION_PROFILE, positionProfileShape } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  COMPLETABLE_POSITION_FACTS,
  joinPositionParts,
  seatName,
  selectDisplayPositions,
} from './display-positions.js';

const row = {
  layer: 'L3' as const,
  runCreatedAt: new Date('2026-11-01T00:00:00Z'),
  grounding: 'verified' as const,
  isMandatory: true,
  roleSlug: null,
  minimumQualifications: null,
  personMonths: null,
  assessment: null,
  ...EMPTY_POSITION_PROFILE,
};

describe('selectDisplayPositions', () => {
  it('completes every fact of the profile, so a field added there is not left behind', () => {
    const profile = Object.keys(positionProfileShape).filter((field) => field !== 'isTeamLeader');
    expect(COMPLETABLE_POSITION_FACTS).toEqual(expect.arrayContaining(profile));
  });

  it('shows one seat for the rows of a reading that name it, each fact from the row that states it', () => {
    const selection = selectDisplayPositions([
      { ...row, title: 'Team Leader', code: 'K-1', maxPoints: 30 },
      { ...row, title: 'TEAM  LEADER', generalExperienceYears: 15, isTeamLeader: true },
      { ...row, title: 'Team Leader', personMonths: 22.5, maxPoints: 99 },
    ]);
    expect(selection.rows).toHaveLength(1);
    expect(selection.rows[0]).toMatchObject({
      title: 'Team Leader',
      code: 'K-1',
      maxPoints: 30,
      generalExperienceYears: 15,
      isTeamLeader: true,
      personMonths: 22.5,
    });
    expect(selection.superseded).toBe(2);
  });

  it('tells two team lists apart, and a row without a list from both', () => {
    const selection = selectDisplayPositions([
      { ...row, title: 'Geotechnical Expert', staffGroup: 'Design', maxPoints: 2 },
      { ...row, title: 'Geotechnical Expert', staffGroup: ' design ', personMonths: 4 },
      { ...row, title: 'Geotechnical Expert', staffGroup: 'Supervision', maxPoints: 3 },
      { ...row, title: 'Geotechnical Expert', generalExperienceYears: 10 },
    ]);
    expect(selection.rows.map((position) => [position.staffGroup, position.maxPoints])).toEqual([
      [null, null],
      ['Design', 2],
      ['Supervision', 3],
    ]);
    expect(selection.rows[1]?.personMonths).toBe(4);
  });

  it('leaves a row that selects none of the facts as it is', () => {
    const bare = {
      layer: 'L2' as const,
      runCreatedAt: new Date('2026-11-01T00:00:00Z'),
      grounding: 'verified' as const,
      isMandatory: true,
    };
    const selection = selectDisplayPositions([
      { ...bare, title: 'Economist' },
      { ...bare, title: 'Economist' },
    ]);
    expect(selection.rows).toEqual([{ ...bare, title: 'Economist' }]);
  });

  it('shows a seat from the preferred reading alone, whatever another reading filed it under', () => {
    const older = { ...row, layer: 'L2' as const, runCreatedAt: new Date('2026-10-01T00:00:00Z') };
    const selection = selectDisplayPositions([
      { ...older, title: 'Team Leader', staffGroup: 'Experts', maxPoints: 40, personMonths: 12 },
      { ...row, title: 'Team Leader (TL)', maxPoints: 30 },
    ]);
    expect(selection.rows).toHaveLength(1);
    expect(selection.rows[0]).toMatchObject({ maxPoints: 30, personMonths: null });
    expect(selection.superseded).toBe(1);
  });
});

describe('seatName', () => {
  it.each([
    ["Team Leader/Engineer's Representative", 'Team Leader / Engineer’s Representative (TL/ER)'],
    ['Material Engineer', 'Materials Engineer (ME)'],
    ['"Engineer" / Project Director', 'Engineer/ Project Director'],
    ["Designer's Representative", "Designer's Representatives"],
    ['Руководитель группы', 'РУКОВОДИТЕЛЬ  ГРУППЫ (РГ)'],
  ])('reads %s and %s as one seat', (left, right) => {
    expect(seatName(left)).toBe(seatName(right));
  });

  it.each([
    ['Land Surveyor no.1', 'Land Surveyor no.2'],
    ['Engineer (Roads)', 'Engineer (Bridges)'],
    ['Road Inspector (I)', 'Road Inspector (II)'],
    ['Site Supervisor', 'Site Supervisor / Road Inspector'],
  ])('keeps %s and %s apart', (left, right) => {
    expect(seatName(left)).not.toBe(seatName(right));
  });
});

describe('joinPositionParts', () => {
  const part = {
    roleSlug: null,
    minimumQualifications: null,
    personMonths: null,
    assessment: null,
    ...EMPTY_POSITION_PROFILE,
  };

  // The parts of the Moldova C24 supervision RFP, as its reading returned them.
  const moldova = [
    {
      ...part,
      title: "Team Leader/Engineer's Representative",
      code: 'K-1',
      isKeyExpert: true,
      maxPoints: 30,
    },
    { ...part, title: 'Quantity Surveyor', code: 'K-3', isKeyExpert: true, maxPoints: 20 },
    {
      ...part,
      title: "Team Leader / Engineer's Representative (TL/ER)",
      code: 'TL/ER',
      staffGroup: 'Key Staff',
      isKeyExpert: true,
      personMonths: 22.5,
    },
    {
      ...part,
      title: 'Quantity Surveyor (QS)',
      staffGroup: 'Key Staff',
      isKeyExpert: true,
      personMonths: 21,
    },
    {
      ...part,
      title: 'Quantity Surveyor',
      staffGroup: 'Non-Key Staff',
      isKeyExpert: false,
      personMonths: 14,
    },
    {
      ...part,
      title: "Team Leader / Engineer's Representative (TL/ER)",
      code: 'Key Expert no.1',
      isKeyExpert: true,
      isTeamLeader: true,
      generalExperienceYears: 15,
    },
    { ...part, title: 'Quantity Surveyor (QS)', isKeyExpert: true, generalExperienceYears: 10 },
    { ...part, title: 'Quantity Surveyor', roleSlug: 'quantity-surveyor' },
  ];

  it('joins the points, the person-months and the requirements a document states apart', () => {
    const { rows, dropped } = joinPositionParts(moldova);
    expect(
      rows.map((seat) => [
        seat.title,
        seat.code,
        seat.staffGroup,
        seat.maxPoints,
        seat.personMonths,
      ]),
    ).toEqual([
      ["Team Leader/Engineer's Representative", 'K-1', 'Key Staff', 30, 22.5],
      ['Quantity Surveyor', 'K-3', 'Key Staff', 20, 21],
      ['Quantity Surveyor', null, 'Non-Key Staff', null, 14],
    ]);
    expect(rows[0]).toMatchObject({ isTeamLeader: true, generalExperienceYears: 15 });
    expect(rows[1]?.generalExperienceYears).toBe(10);
    // The bare "Quantity Surveyor" could be either seat and says nothing of its own.
    expect(dropped).toBe(1);
  });

  it('keeps a part that could belong to several seats when it states something', () => {
    const { rows, dropped } = joinPositionParts([
      { ...part, title: 'Geotechnical Expert', staffGroup: 'Design' },
      { ...part, title: 'Geotechnical Expert', staffGroup: 'Supervision' },
      { ...part, title: 'Geotechnical Expert', generalExperienceYears: 10 },
      { ...part, title: 'Geotechnical Expert', education: 'MSc' },
    ]);
    expect(
      rows.map((seat) => [seat.staffGroup, seat.generalExperienceYears, seat.education]),
    ).toEqual([
      ['Design', null, null],
      ['Supervision', null, null],
      [null, 10, 'MSc'],
    ]);
    expect(dropped).toBe(0);
  });

  it('gives the same seats whichever part the reading met first', () => {
    const seats = (parts: typeof moldova) =>
      joinPositionParts(parts)
        .rows.map((seat) => [
          seat.staffGroup,
          seat.maxPoints,
          seat.personMonths,
          seat.generalExperienceYears,
        ])
        .sort();
    expect(seats([...moldova].reverse())).toEqual(seats(moldova));
  });

  it('leaves out a name the document gives to a seat it describes under a longer one', () => {
    const staff = [
      { ...part, title: 'Site Supervisor / Road Inspector no. 1', personMonths: 21 },
      { ...part, title: 'Site Supervisor/ Road Inspector no. 2', personMonths: 21 },
      // The staffing table's footnote: "The Road Inspector has the responsibility of the Site Supervisor …".
      { ...part, title: 'Road Inspector' },
      { ...part, title: 'Land Surveyor no.1', personMonths: 18 },
      { ...part, title: 'Land Surveyor' },
      { ...part, title: 'Bridge Inspector' },
    ];
    const { rows, dropped } = joinPositionParts(staff);
    expect(rows.map((seat) => seat.title)).toEqual([
      'Site Supervisor / Road Inspector no. 1',
      'Site Supervisor/ Road Inspector no. 2',
      'Land Surveyor no.1',
      'Bridge Inspector',
    ]);
    expect(dropped).toBe(2);
    expect(joinPositionParts([...staff].reverse()).rows).toHaveLength(4);
  });

  it('leaves out the second name a document prints beside the first where the seat is described', () => {
    const { rows, dropped } = joinPositionParts([
      {
        ...part,
        title: 'Project Planning/Monitoring/Reporting Expert (PMRE)',
        code: 'PMRE',
        generalExperienceYears: 7,
        evidenceQuote:
          'Specific Credentials and Job Description for the Project Scheduling/Control Expert Project Planning/Monitoring/Reporting Expert (PMRE) Section 7.',
      },
      {
        ...part,
        title: 'Project Scheduling/Control Expert',
        evidenceQuote:
          'Job Description: The Project Scheduling/Control Expert shall: - Monitor the timely submission by the Contractor of the Programme;',
      },
    ]);
    expect(rows.map((seat) => seat.code)).toEqual(['PMRE']);
    expect(dropped).toBe(1);
  });

  it("keeps a seat that another seat's sentence only mentions, and one named nowhere else", () => {
    const sentence =
      'The team shall include a Hydrologist with ten years of experience and a Geologist.';
    const { rows, dropped } = joinPositionParts([
      { ...part, title: 'Hydrologist', generalExperienceYears: 10, evidenceQuote: sentence },
      { ...part, title: 'Geologist', evidenceQuote: sentence },
      { ...part, title: 'Economist' },
      // Two team lists that each name the seat and say nothing more stay two seats.
      { ...part, title: 'Surveyor', staffGroup: 'Design' },
      { ...part, title: 'Surveyor', staffGroup: 'Supervision' },
    ]);
    expect(rows.map((seat) => seat.title)).toEqual([
      'Hydrologist',
      'Geologist',
      'Economist',
      'Surveyor',
      'Surveyor',
    ]);
    expect(dropped).toBe(0);
  });
});
