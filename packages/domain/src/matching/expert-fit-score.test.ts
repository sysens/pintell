import { describe, expect, it } from 'vitest';

import { type ExpertProfileFacts, type PositionAsk, scoreExpertFit } from './expert-fit.js';
import { compareExpertFits, type ExpertFit } from './expert-fit-grade.js';

const TODAY = '2026-11-27';

const ask: PositionAsk = {
  title: 'Team Leader / Senior Highway Engineer',
  generalExperienceYears: 15,
  specificExperienceYears: 10,
  similarAssignments: null,
  education: 'University degree in Highway or Civil Engineering',
  minimumQualifications: null,
  languageRequirements:
    'Sound English; knowledge of Russian and experience in CIS countries preferred',
};

const full: ExpertProfileFacts = {
  titles: ['Team Leader | Road Rehabilitation', 'Resident Engineer'],
  experienceYears: 22,
  degree: 'master',
  fieldsOfStudy: ['Civil Engineering'],
  languages: [
    { name: 'English', proficiency: 'professional' },
    { name: 'Russian', proficiency: 'working' },
  ],
  engagements: [
    {
      title: 'Highway Engineer',
      region: 'Georgia',
      startDate: '2004-01-01',
      endDate: '2012-01-01',
    },
    {
      title: 'Team Leader, road supervision',
      region: null,
      startDate: '2012-01-01',
      endDate: null,
    },
    {
      title: 'Senior Highway Engineer',
      region: 'Kazakhstan',
      startDate: '2012-06-01',
      endDate: '2016-06-01',
    },
  ],
};

const silent: ExpertProfileFacts = {
  titles: ['Team Leader at a consultancy'],
  experienceYears: null,
  degree: null,
  fieldsOfStudy: [],
  languages: [],
  engagements: [],
};

const outcomes = (fit: ExpertFit): Record<string, string> =>
  Object.fromEntries(
    fit.factors.map((entry) => [`${entry.factor}${entry.preferred ? '?' : ''}`, entry.outcome]),
  );
const factor = (fit: ExpertFit, name: string, preferred = false) =>
  fit.factors.find((entry) => entry.factor === name && entry.preferred === preferred);

describe('scoreExpertFit', () => {
  it('scores a profile that shows everything asked at 100 with full coverage', () => {
    const fit = scoreExpertFit(ask, full, TODAY);
    expect(outcomes(fit)).toEqual({
      seat: 'met',
      title: 'met',
      specific: 'met',
      experience: 'met',
      education: 'met',
      field: 'met',
      languages: 'met',
      'languages?': 'met',
      'region?': 'met',
    });
    expect(fit).toMatchObject({ score: 100, coverage: 1, evidence: 1 });
  });

  it('counts the years in the specialty from the engagements, overlaps once', () => {
    const fit = scoreExpertFit(ask, full, TODAY);
    // 2004-2012 and 2012-2016 as a highway engineer; years leading a team are not years in it.
    expect(factor(fit, 'specific')).toMatchObject({ asked: 10, held: 12, outcome: 'met' });
    expect(factor(fit, 'specific')?.evidence).toBe('Senior Highway Engineer');
    expect(fit.specialtyYears).toBe(12);
    expect(factor(fit, 'region', true)?.evidence).toBe('Georgia, Kazakhstan');
  });

  it('gives years short of what is asked their share, not a miss', () => {
    const short = scoreExpertFit(ask, { ...full, engagements: full.engagements.slice(2) }, TODAY);
    expect(factor(short, 'specific')).toMatchObject({ outcome: 'partial', asked: 10, held: 4 });
    expect(short.score).toBeLessThan(100);
    expect(short.score).toBeGreaterThan(59);
  });

  it('counts what a profile does not say as unknown, never as a miss', () => {
    const fit = scoreExpertFit(ask, silent, TODAY);
    expect(fit.score).toBe(100);
    expect(fit.coverage).toBe(0.3);
    expect(fit.factors.filter((entry) => entry.outcome === 'unknown')).toHaveLength(7);
  });

  it('does not take a language the profile leaves out for one the person lacks', () => {
    const fit = scoreExpertFit(
      ask,
      { ...full, languages: [{ name: 'Arabic', proficiency: 'native' }] },
      TODAY,
    );
    expect(factor(fit, 'languages')?.outcome).toBe('unknown');
    expect(fit.score).toBe(100);
  });

  it('does not take the name of a degree for its field', () => {
    const fit = scoreExpertFit(
      ask,
      {
        ...full,
        fieldsOfStudy: ['Master of Business Administration - MBA', 'Bachelor of Engineering - BE'],
      },
      TODAY,
    );
    expect(factor(fit, 'field')?.outcome).toBe('unknown');
  });

  it('caps the score of an expert shown to miss what is required', () => {
    const junior = scoreExpertFit(ask, { ...full, experienceYears: 6 }, TODAY);
    expect(factor(junior, 'experience')).toMatchObject({ outcome: 'unmet', asked: 15, held: 6 });
    expect(junior.score).toBe(59);
    const lower = scoreExpertFit(
      { ...ask, education: 'Master’s degree in Civil Engineering' },
      { ...full, degree: 'bachelor' },
      TODAY,
    );
    expect(factor(lower, 'education')?.outcome).toBe('unmet');
    expect(lower.score).toBeLessThanOrEqual(59);
  });

  it('takes a career a little short of the years asked as short, not as a miss', () => {
    const nearly = scoreExpertFit(ask, { ...full, experienceYears: 13 }, TODAY);
    expect(factor(nearly, 'experience')).toMatchObject({ outcome: 'partial', held: 13 });
    expect(nearly.score).toBeGreaterThan(59);
  });

  it('knows a title by the seat it is filed under as well as by its words', () => {
    const position: PositionAsk = {
      ...ask,
      title: 'Environmental, Health and Safety Specialist',
      generalExperienceYears: null,
      specificExperienceYears: null,
      education: null,
      languageRequirements: null,
    };
    const fit = scoreExpertFit(position, { ...silent, titles: ['HSE Manager'] }, TODAY);
    expect(factor(fit, 'title')).toMatchObject({ outcome: 'met', evidence: 'HSE Manager' });
    const other = scoreExpertFit(position, { ...silent, titles: ['Accountant'] }, TODAY);
    expect(factor(other, 'title')).toMatchObject({ outcome: 'unmet' });
  });

  it('does not count the years of another profession of the same seat', () => {
    // Environmental and social specialists share a seat; their years are not each other's.
    const position: PositionAsk = {
      ...ask,
      title: 'Social Safeguards Specialist',
      generalExperienceYears: 12,
      specificExperienceYears: 8,
    };
    const engaged = (title: string): ExpertProfileFacts => ({
      ...full,
      titles: [title],
      engagements: [{ title, region: null, startDate: '2010-01-01', endDate: '2022-01-01' }],
    });
    const social = scoreExpertFit(position, engaged('Social Development Specialist'), TODAY);
    const ecologist = scoreExpertFit(position, engaged('Environmental Consultant'), TODAY);
    expect(factor(social, 'specific')).toMatchObject({ outcome: 'met', held: 12 });
    expect(factor(ecologist, 'specific')?.outcome).toBe('unknown');
    expect([ecologist, social].sort(compareExpertFits)).toEqual([social, ecologist]);
    // An abbreviation is the words it stands for.
    const safety = scoreExpertFit(
      { ...position, title: 'Occupational Health and Safety Specialist' },
      engaged('HSE Manager'),
      TODAY,
    );
    expect(factor(safety, 'specific')).toMatchObject({ outcome: 'met', held: 12 });
  });

  it('files a title under the seat without counting its years as the specialty', () => {
    // The laboratory seat holds medical laboratories too: the same seat, another profession.
    const position: PositionAsk = { ...ask, title: 'Pavement and Materials Engineer' };
    const engaged = (title: string): ExpertProfileFacts => ({
      ...full,
      titles: [title],
      engagements: [{ title, region: null, startDate: '2010-01-01', endDate: '2022-01-01' }],
    });
    const medical = scoreExpertFit(position, engaged('Laboratory Specialist'), TODAY);
    expect(factor(medical, 'title')?.outcome).toBe('met');
    expect(factor(medical, 'specific')?.outcome).toBe('unknown');
    const materials = scoreExpertFit(position, engaged('Senior Materials Engineer'), TODAY);
    expect(factor(materials, 'specific')).toMatchObject({ outcome: 'met', held: 12 });
    expect([medical, materials].sort(compareExpertFits)).toEqual([materials, medical]);
  });

  it('lowers the score for other titles without capping it', () => {
    const other = scoreExpertFit(ask, { ...full, titles: ['Accountant'] }, TODAY);
    expect(factor(other, 'title')?.outcome).toBe('unmet');
    expect(other.score).toBeGreaterThan(59);
    expect(other.score).toBeLessThan(100);
  });

  it('counts assignments held in the specialty, and proves nothing from too few', () => {
    const position = { ...ask, similarAssignments: 2 };
    expect(factor(scoreExpertFit(position, full, TODAY), 'similar')).toMatchObject({
      outcome: 'met',
      asked: 2,
      held: 2,
    });
    const one = { ...full, engagements: full.engagements.slice(0, 1) };
    expect(factor(scoreExpertFit(position, one, TODAY), 'similar')?.outcome).toBe('unknown');
  });

  it('asks nothing of a factor the position is silent on', () => {
    const fit = scoreExpertFit(
      {
        title: 'Geologist',
        generalExperienceYears: null,
        specificExperienceYears: null,
        similarAssignments: null,
        education: null,
        minimumQualifications: null,
        languageRequirements: null,
      },
      { ...full, titles: ['Engineering Geologist'] },
      TODAY,
    );
    expect(fit.factors.map((entry) => entry.factor)).toEqual(['seat', 'title']);
    expect(fit).toMatchObject({ score: 100, coverage: 1 });
  });

  it('ranks a confirmed fit before one known only by its headline, and a miss last', () => {
    const confirmed = scoreExpertFit(ask, full, TODAY);
    const headlineOnly = scoreExpertFit(ask, silent, TODAY);
    const miss = scoreExpertFit(
      ask,
      { ...full, titles: ['Accountant'], experienceYears: 3 },
      TODAY,
    );
    const ranked = [miss, headlineOnly, confirmed].sort(compareExpertFits);
    expect(ranked).toEqual([confirmed, headlineOnly, miss]);
  });

  it('ranks the longer record in the specialty first among equals', () => {
    const position = { ...ask, generalExperienceYears: null, specificExperienceYears: null };
    const longer = scoreExpertFit(position, full, TODAY);
    const shorter = scoreExpertFit(
      position,
      { ...full, engagements: full.engagements.slice(2) },
      TODAY,
    );
    expect(longer.evidence).toBe(shorter.evidence);
    expect([shorter, longer].sort(compareExpertFits)).toEqual([longer, shorter]);
  });
});
