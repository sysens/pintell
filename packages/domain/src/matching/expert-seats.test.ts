import { describe, expect, it } from 'vitest';

import { scoreExpertFit } from './expert-fit.js';
import { titleAlternatives } from './expert-fit-titles.js';
import {
  isStaffPool,
  RELATED_SEATS,
  rolesForSeat,
  RULED_SEATS,
  seatForPosition,
  seatsFilling,
} from './expert-seats.js';

// The staffing table of the Moldova C24 supervision Request for Proposals.

describe('seatForPosition on a staffing table', () => {
  it.each([
    ['Site Supervisor / Road Inspector no. 1', 'resident-engineer-structural-engineer'],
    ['Road Inspector', 'resident-engineer-structural-engineer'],
    ['Bridge Inspector', 'resident-engineer-structural-engineer'],
    ['Laboratory Assistant no.2', 'materials-laboratory-engineer'],
    ['Land Surveyor no.1', 'land-surveyor'],
    ['Road Safety Inspector', 'road-safety-specialist'],
    ['Claims / Contract Specialist (CS)', 'procurement-contract-specialist-fidic'],
    ['Project Planning/Monitoring/Reporting Expert (PMRE)', 'planning-scheduling-engineer'],
    ['Project Scheduling/Control Expert', 'planning-scheduling-engineer'],
    ['"Engineer" / Project Director', 'team-leader-project-manager'],
  ])('files %s under %s', (title, seat) => {
    expect(seatForPosition(title)).toBe(seat);
  });

  it.each(["Designer's Representative", 'Driver'])('gives %s no seat', (title) => {
    expect(seatForPosition(title)).toBeNull();
  });
});

// The staffing table of a Tajik design Terms of Reference in Russian (training centre and laboratory).
describe('seatForPosition on a Russian design team', () => {
  it.each([
    ['Директор организации по проектированию зданий и сооружений', 'team-leader-project-manager'],
    ['Директор проекта', 'team-leader-project-manager'],
    ['Заместитель директора проекта', 'deputy-team-leader'],
    ['Главный бухгалтер организации', 'financial-management-specialist'],
    ['Chief Accountant', 'financial-management-specialist'],
    ['Инженер ВК', 'water-supply-engineer'],
  ])('files %s under %s', (title, seat) => {
    expect(seatForPosition(title)).toBe(seat);
  });

  // No seat of the directory is a process engineer's, and a finance director is not a project's.
  it.each([
    'Инженер технолог',
    'Финансовый директор',
    // A water chemist of the design team: the laboratory is a building it designs.
    'Лаборант (разделы ТХ Лаборатории, Учебного Центра, Общежития)',
  ])('gives %s no seat', (title) => {
    expect(seatForPosition(title)).toBeNull();
  });
});

// Titles of the seventeen sample Terms of Reference (Central Asia) that no rule knew, or knew wrongly.
describe('seatForPosition on the sample Terms of Reference', () => {
  it.each([
    [
      'Public Consultation and Engagement Specialist',
      'community-development-stakeholder-engagement-specialist',
    ],
    [
      'Специалист по общественным консультациям и взаимодействию',
      'community-development-stakeholder-engagement-specialist',
    ],
    // A replacement cost survey values lost assets; it is no cost estimate.
    ['Replacement Cost Survey Specialist', 'valuation-compensation-specialist'],
    ['Специалист по оценке стоимости возмещения', 'valuation-compensation-specialist'],
    ['110 kV OHL Engineer, international', 'transmission-distribution-engineer'],
    ['Инженер-электрик по ВЛ', 'transmission-distribution-engineer'],
    ['Commercial Metering Specialist', 'transmission-distribution-engineer'],
    ['Специалист по коммерческому учёту', 'transmission-distribution-engineer'],
    ['Insulation and Overvoltage Engineer', 'power-systems-engineer'],
    ['Инженер по изоляции и перенапряжениям', 'power-systems-engineer'],
    // "телемеханике" holds "механик", which filed it under building services.
    ['Инженер по связи и телемеханике', 'scada-instrumentation-control-engineer'],
    ['Инженер по релейной защите и автоматике', 'scada-instrumentation-control-engineer'],
    ['Electronic engineer', 'scada-instrumentation-control-engineer'],
    ['Aquatic eDNA Lead', 'environmental-social-expert'],
    ['Botanist', 'environmental-social-expert'],
    ['Entomologist', 'environmental-social-expert'],
    ['Geophysical specialist', 'engineering-geologist'],
    ['Expert in economics', 'economist'],
    ['Hydromelioration engineer', 'irrigation-drainage-engineer'],
  ])('files %s under %s', (title, seat) => {
    expect(seatForPosition(title)).toBe(seat);
  });

  it.each([
    ['Cost Engineer', 'quantity-surveyor-cost-engineer'],
    ['Communication Specialist', 'communication-specialist'],
    ['Инженер-механик', 'mep-engineer'],
  ])('still files %s under %s', (title, seat) => {
    expect(seatForPosition(title)).toBe(seat);
  });

  // Enumerators have no seat of their own.
  it('gives local data collectors no seat', () => {
    expect(seatForPosition('Local Data Collection and Processing Specialists')).toBeNull();
  });
});

describe('isStaffPool', () => {
  it.each([
    'other non-key Experts',
    'other short-term Experts',
    'Short-term experts (as the need may arise)',
    'Short-term specialists/experts',
    'Support staff as required',
    'Прочие специалисты',
    'Support Staff',
    'Technical and support staff',
    'Administrative staff (as per Form TECH-6)',
    'Вспомогательный персонал',
    'Field Teams (Local)',
    'Technicians to conduct field investigations, sampling and monitoring',
  ])('reads %s as a pool nobody is named for', (title) => {
    expect(isStaffPool(title)).toBe(true);
  });

  it.each([
    'Short-term Hydrologist',
    'Environmental Expert',
    'Site Supervisors',
    'Team Leader',
    'Another Structural Engineer',
    'Support Staff Coordinator',
    'Administrative Officer',
    'Field Engineer',
    'CAD Technicians (2)',
  ])('reads %s as a position', (title) => {
    expect(isStaffPool(title)).toBe(false);
  });
});

describe('rolesForSeat', () => {
  it('fills a seat from the taxonomy roles filed beside it, and an engineering seat from itself', () => {
    expect(rolesForSeat('quantity-surveyor-cost-engineer')).toEqual(['quantity-surveyor']);
    expect(rolesForSeat('resident-engineer-structural-engineer')).toEqual([]);
  });
});

describe('seatsFilling', () => {
  it('fills a social development position from the environmental and social experts too', () => {
    expect(seatsFilling('gender-social-development-specialist')).toEqual([
      'gender-social-development-specialist',
      'environmental-social-expert',
    ]);
    expect(seatsFilling('environmental-social-expert')).toEqual(['environmental-social-expert']);
  });

  it('fills a bridge or a highway position from the structural engineers too', () => {
    expect(seatsFilling('bridge-engineer')).toEqual([
      'bridge-engineer',
      'resident-engineer-structural-engineer',
    ]);
    expect(seatsFilling('resident-engineer-structural-engineer')).toEqual([
      'resident-engineer-structural-engineer',
      'highway-pavement-engineer',
      'bridge-engineer',
    ]);
  });

  it('relates only seats the rules can name', () => {
    for (const [seat, related] of Object.entries(RELATED_SEATS)) {
      expect(RULED_SEATS).toContain(seat);
      expect(RULED_SEATS).toEqual(expect.arrayContaining([...related]));
    }
  });
});

// Titles as the Tajikistan agro-logistics Terms of Reference and the Moldova RFP print them.
describe('a title with alternatives and brackets', () => {
  const position = (title: string) => ({
    title,
    generalExperienceYears: null,
    specificExperienceYears: null,
    similarAssignments: null,
    education: null,
    minimumQualifications: null,
    languageRequirements: null,
  });
  const titled = (...titles: string[]) => ({
    titles,
    experienceYears: null,
    degree: null,
    fieldsOfStudy: [],
    languages: [],
    engagements: [],
  });
  const role = (title: string, ...titles: string[]) =>
    scoreExpertFit(position(title), titled(...titles), '2026-11-27').factors.find(
      (entry) => entry.factor === 'title',
    )?.outcome;

  it('reads a slash as either title and leaves a bracketed place out of it', () => {
    expect(titleAlternatives('Structural/Civil Engineer (ALC in Balkhi district)')).toEqual([
      ['structur'],
      ['civil'],
    ]);
    expect(titleAlternatives('Site Supervisor / Road Inspector no. 1')).toEqual([
      ['site', 'supervisor'],
      ['road', 'inspector'],
    ]);
    expect(titleAlternatives('Инженер-строитель или конструктор')).toEqual([
      ['строитель'],
      ['конструктор'],
    ]);
    // Brackets that are all the title says are the title.
    expect(titleAlternatives('Engineer (Roads)')).toEqual([['road']]);
  });

  it('finds a civil engineer for a Structural/Civil Engineer, whatever district it serves', () => {
    const title = 'Structural/Civil Engineer (ALC in Balkhi district)';
    expect(role(title, 'Senior Civil Engineer')).toBe('met');
    expect(role(title, 'Structural Design Lead')).toBe('met');
    expect(role(title, 'Chief Accountant')).toBe('unmet');
    expect(role('Site Supervisor / Road Inspector no. 1', 'Site Supervisor')).toBe('met');
    expect(role('Team Leader (Resident Engineer)', 'Team Leader, roads')).toBe('met');
  });
});
