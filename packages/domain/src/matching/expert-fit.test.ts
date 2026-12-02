import { describe, expect, it } from 'vitest';

import { coveredYears } from './engagement-years.js';
import {
  countriesIn,
  requiredDegree,
  requiredFields,
  requiredLanguages,
  welcomedLanguages,
} from './expert-fit-asks.js';
import { titleWords } from './expert-fit-titles.js';
import { RULED_SEATS, seatForPosition } from './expert-seats.js';

// Titles and requirements as the sample Requests for Proposals and Terms of
// Reference print them (Moldova, Lebanon, Kazakhstan, Kyrgyzstan, Tajikistan, Uzbekistan).

describe('seatForPosition', () => {
  it.each([
    ['K-1 Team Leader / Engineer’s Representative', 'team-leader-project-manager'],
    ['Team Leader / Deputy Resident Engineer', 'team-leader-project-manager'],
    ['Project Manager / Team Leader (international)', 'team-leader-project-manager'],
    ['Chief Project Engineer, GIP (national)', 'team-leader-project-manager'],
    ['Главный инженер проекта (ГИП)', 'team-leader-project-manager'],
    ['Resident Engineer / Road Engineer (international)', 'resident-engineer-structural-engineer'],
    ['Bridges and Structures Engineer', 'bridge-engineer'],
    ['Bridge Inspector', 'resident-engineer-structural-engineer'],
    ['Highway Design Engineer', 'highway-pavement-engineer'],
    ['Team Leader / Highway Engineer', 'team-leader-project-manager'],
    ['Deputy Team Leader / Hydrologist', 'deputy-team-leader'],
    ['Structural Designer (reinforced concrete)', 'resident-engineer-structural-engineer'],
    ['Materials Engineer', 'materials-laboratory-engineer'],
    ['Pavement / Quality Assurance and Materials Engineer', 'qa-qc-expert'],
    ['Laboratory Specialist', 'materials-laboratory-engineer'],
    ['Quantity Surveyor', 'quantity-surveyor-cost-engineer'],
    ['Cost Estimator', 'quantity-surveyor-cost-engineer'],
    ['Contract Specialist', 'procurement-contract-specialist-fidic'],
    [
      'Contract (FIDIC) and Procurement Specialist (national)',
      'procurement-contract-specialist-fidic',
    ],
    ['Occupational Health and Safety Specialist', 'hse-specialist'],
    ['Environmental, Health and Safety Specialist (international)', 'hse-specialist'],
    ['Environmental Specialist', 'environmental-social-expert'],
    ['Social Safeguards Specialist (international)', 'environmental-social-expert'],
    ['Biodiversity Expert', 'environmental-social-expert'],
    ['Air Quality and Dust Control Specialist', 'environmental-social-expert'],
    ['Geotechnical Expert', 'geotechnical-engineer'],
    ['Geologist', 'engineering-geologist'],
    ['Hydrogeologist', 'hydrogeologist'],
    ['Heating and Ventilation Engineer', 'mep-engineer'],
    ['Water Supply and Sewerage Engineer', 'water-supply-engineer'],
    ['Wastewater Treatment Engineer', 'wastewater-sewerage-engineer'],
    ['Substation Electrical Engineer', 'transmission-distribution-engineer'],
    ['Architect', 'architect-design-architect'],
    ['Planning Engineer', 'planning-scheduling-engineer'],
    ['Urban Planner', 'urban-planner'],
    ['Transport Planner', 'traffic-engineer-transport-planner'],
    ['Road Safety Specialist', 'road-safety-specialist'],
    ['Land Surveyor', 'land-surveyor'],
    ['GIS / Spatial Planning Expert', 'gis-specialist'],
    ['Transport Economist', 'economist'],
    ['Lawyer', 'legal-advisor'],
    ['Financial Management Specialist', 'financial-management-specialist'],
    ['Monitoring and Evaluation Specialist', 'monitoring-evaluation-specialist'],
    ['Resettlement Specialist', 'resettlement-land-acquisition-specialist'],
    ['Railway Engineer', 'railway-engineer'],
    ['Инженер-гидролог', 'hydrologist'],
    ['Infrastructure Engineer', 'resident-engineer-structural-engineer'],
  ])('files %s under %s', (title, seat) => {
    expect(seatForPosition(title)).toBe(seat);
  });

  // A chief accountant now has the financial management seat (expert-seats.test.ts).
  it.each(['Translator / Interpreter', 'Office Manager', 'Infrastructure Investment Officer', ''])(
    'gives %s no seat rather than a wrong one',
    (title) => {
      expect(seatForPosition(title)).toBeNull();
    },
  );

  it('names only seats of the form a category slug takes', () => {
    for (const slug of RULED_SEATS) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/u);
    }
    expect(new Set(RULED_SEATS).size).toBe(RULED_SEATS.length);
  });
});

describe('what a requirement asks', () => {
  it('takes the degree named first as the least accepted', () => {
    expect(requiredDegree('Degree in Civil Engineering, preferably a Master’s')).toBe('bachelor');
    expect(requiredDegree('MSc or PhD in Environmental Sciences')).toBe('master');
    expect(requiredDegree('BS/BE in Urban Planning (MSc/PhD a plus)')).toBe('bachelor');
    expect(requiredDegree('Высшее техническое образование по специальности')).toBe('bachelor');
    expect(requiredDegree('15 years of experience in road works')).toBeNull();
    expect(requiredDegree(null)).toBeNull();
  });

  it('requires the languages a clause demands, not the ones it welcomes', () => {
    expect(
      requiredLanguages('Fluent English required; Russian and/or Kazakh an advantage'),
    ).toEqual(['english']);
    expect(requiredLanguages('English, Russian and Tajik')).toEqual([
      'english',
      'russian',
      'tajik',
    ]);
    expect(requiredLanguages('Experience in the European Region')).toEqual([]);
  });

  it('keeps the words of a title that tell one position from another', () => {
    expect(titleWords('K-2 Senior Materials Engineer (international)')).toEqual(['materi']);
    expect(titleWords('Team Leader / Project Manager')).toEqual([
      'team',
      'leader',
      'project',
      'manager',
    ]);
  });

  it('reads a word and what is made from it as one', () => {
    expect(titleWords('Hydrogeologist')).toEqual(titleWords('hydrogeology'));
    expect(titleWords('Economist')).toEqual(titleWords('Economics'));
    expect(titleWords('Structural Engineer')).toEqual(titleWords('Structures Engineer'));
    // Not every shared beginning is a shared word.
    expect(titleWords('Safety')).not.toEqual(titleWords('Safeguards'));
  });

  it('tells the languages a clause welcomes from the ones it demands', () => {
    const text = 'Fluent English required; Russian and/or Kazakh an advantage';
    expect(welcomedLanguages(text)).toEqual(['russian', 'kazakh']);
    expect(welcomedLanguages('English, Russian and Tajik')).toEqual([]);
    expect(requiredLanguages('Свободное владение русским и английским языками')).toEqual([
      'english',
      'russian',
    ]);
    // "Russian" is a language, not the country.
    expect(countriesIn('Knowledge of Russian')).toEqual([]);
  });

  it('names the disciplines of a degree, not the degree', () => {
    expect(
      requiredFields('Master’s degree in civil engineering, geology or other relevant fields'),
    ).toEqual(['civil', 'geolog']);
    expect(
      requiredFields(
        'Engineer with a minimum of Bachelor of Science degree in respective subjects',
      ),
    ).toEqual([]);
    expect(requiredFields(null)).toEqual([]);
  });

  it('reads a group of countries as its members', () => {
    expect(countriesIn('experience in CIS countries')).toContain('Uzbekistan');
    expect(countriesIn('experience in Central Asia')).toEqual([
      'Uzbekistan',
      'Kazakhstan',
      'Kyrgyzstan',
      'Tajikistan',
      'Turkmenistan',
    ]);
    expect(countriesIn('Experience working in Kazakhstan')).toEqual(['Kazakhstan']);
  });
});

describe('coveredYears', () => {
  it('counts overlapping engagements once', () => {
    const periods = [
      { startDate: '2015-01-01', endDate: '2018-01-01' },
      { startDate: '2017-01-01', endDate: '2020-01-01' },
    ];
    expect(coveredYears(periods, '2026-11-27')).toBe(5);
  });

  it('counts an ongoing engagement to today and nothing for an undated one', () => {
    expect(coveredYears([{ startDate: '2020-11-27', endDate: null }], '2026-11-27')).toBe(6);
    expect(coveredYears([{ startDate: null, endDate: null }], '2026-11-27')).toBeNull();
  });
});
