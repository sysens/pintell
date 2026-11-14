import { describe, expect, it } from 'vitest';

import {
  compareExpertFits,
  type ExpertProfileFacts,
  type PositionAsk,
  requiredDegree,
  requiredLanguages,
  scoreExpertFit,
  titleWords,
} from './expert-fit.js';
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
    ['Bridges and Structures Engineer', 'resident-engineer-structural-engineer'],
    ['Highway Design Engineer', 'resident-engineer-structural-engineer'],
    ['Structural Designer (reinforced concrete)', 'resident-engineer-structural-engineer'],
    ['Materials Engineer', 'qa-qc-expert'],
    ['Pavement / Quality Assurance and Materials Engineer', 'qa-qc-expert'],
    ['Laboratory Specialist', 'qa-qc-expert'],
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
    ['Geologist', 'geotechnical-engineer'],
    ['Heating and Ventilation Engineer', 'mep-engineer'],
    ['Water Supply and Sewerage Engineer', 'mep-engineer'],
    ['Architect', 'architect-design-architect'],
    ['Planning Engineer', 'planning-scheduling-engineer'],
  ])('files %s under %s', (title, seat) => {
    expect(seatForPosition(title)).toBe(seat);
  });

  it.each([
    'Road Safety Specialist',
    'Land Surveyor',
    'Surveyor',
    'Hydrogeologist',
    'GIS / Spatial Planning Expert',
    'Transport Economist',
    'Lawyer',
    'Chief Accountant',
    '',
  ])('gives %s no seat rather than a wrong one', (title) => {
    expect(seatForPosition(title)).toBeNull();
  });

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
    expect(titleWords('K-2 Senior Materials Engineer (international)')).toEqual(['material']);
    expect(titleWords('Team Leader / Project Manager')).toEqual([
      'team',
      'leader',
      'project',
      'manager',
    ]);
  });
});

const ask: PositionAsk = {
  title: 'Team Leader',
  generalExperienceYears: 15,
  specificExperienceYears: 10,
  education: 'University degree in Highway or Civil Engineering',
  minimumQualifications: null,
  languageRequirements: 'Sound English',
};

const full: ExpertProfileFacts = {
  titles: ['Team Leader | Road Rehabilitation', 'Resident Engineer'],
  experienceYears: 22,
  degree: 'master',
  languages: ['English', 'Russian'],
};

describe('scoreExpertFit', () => {
  it('scores a profile that shows everything asked at 100 with full coverage', () => {
    expect(scoreExpertFit(ask, full)).toEqual({
      score: 100,
      coverage: 1,
      factors: [
        { factor: 'seat', outcome: 'met' },
        { factor: 'title', outcome: 'met' },
        { factor: 'experience', outcome: 'met' },
        { factor: 'education', outcome: 'met' },
        { factor: 'languages', outcome: 'met' },
      ],
    });
  });

  it('counts what a profile does not say as unknown, never as a miss', () => {
    const headlineOnly = scoreExpertFit(ask, {
      titles: ['Team Leader at a consultancy'],
      experienceYears: null,
      degree: null,
      languages: [],
    });
    expect(headlineOnly.score).toBe(100);
    expect(headlineOnly.coverage).toBe(0.3);
    expect(headlineOnly.factors.filter((entry) => entry.outcome === 'unknown')).toHaveLength(3);
  });

  it('marks what the profile shows it lacks', () => {
    const junior = scoreExpertFit(ask, { ...full, experienceYears: 6, languages: ['Arabic'] });
    expect(junior.factors).toContainEqual({ factor: 'experience', outcome: 'unmet' });
    expect(junior.factors).toContainEqual({ factor: 'languages', outcome: 'unmet' });
    expect(junior.score).toBe(50);
    expect(junior.coverage).toBe(1);
  });

  it('asks nothing of a factor the position is silent on', () => {
    const fit = scoreExpertFit(
      {
        title: 'Geologist',
        generalExperienceYears: null,
        specificExperienceYears: null,
        education: null,
        minimumQualifications: null,
        languageRequirements: null,
      },
      { ...full, titles: ['Engineering Geologist'] },
    );
    expect(fit.factors.map((entry) => entry.factor)).toEqual(['seat', 'title']);
    expect(fit).toMatchObject({ score: 100, coverage: 1 });
  });

  it('ranks a confirmed fit before one known only by its headline, and a miss last', () => {
    const confirmed = scoreExpertFit(ask, full);
    const headlineOnly = scoreExpertFit(ask, {
      ...full,
      experienceYears: null,
      degree: null,
      languages: [],
    });
    const miss = scoreExpertFit(ask, { ...full, titles: ['Accountant'], experienceYears: 3 });
    const ranked = [miss, headlineOnly, confirmed].sort(compareExpertFits);
    expect(ranked).toEqual([confirmed, headlineOnly, miss]);
  });
});
