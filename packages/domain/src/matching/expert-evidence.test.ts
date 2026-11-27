import { describe, expect, it } from 'vitest';

import {
  type EvidencePosition,
  evidenceRequirements,
  evidenceRequirementsKey,
  gradeEvidence,
} from './expert-evidence.js';

const POSITION: EvidencePosition = {
  title: 'Team Leader / Senior Highway Engineer',
  generalExperienceYears: 20,
  specificExperienceYears: 10,
  specificExperience: 'design and/or supervision of rigid pavement construction',
  similarAssignments: 4,
  similarAssignmentYears: null,
  education: 'Degree in Civil Engineering, preferably a Master’s',
  minimumQualifications: 'Degree in Civil Engineering and 20 years of experience',
  languageRequirements: 'Excellent English; Russian and experience in CIS countries preferred',
};

const SILENT: EvidencePosition = {
  title: 'Geologist',
  generalExperienceYears: null,
  specificExperienceYears: null,
  specificExperience: null,
  similarAssignments: null,
  similarAssignmentYears: null,
  education: null,
  minimumQualifications: null,
  languageRequirements: null,
};

describe('evidenceRequirements', () => {
  it('asks about the role and whatever the document states, in its own words', () => {
    expect(evidenceRequirements(POSITION)).toEqual([
      {
        id: 'role',
        text: 'Works or has worked in the role the position names: Team Leader / Senior Highway Engineer',
      },
      {
        id: 'specific',
        text: 'At least 10 years in the specialty: design and/or supervision of rigid pavement construction',
      },
      {
        id: 'similar',
        text: 'At least 4 similar assignments held under any one of these titles or another title for the same job (Team Leader; Senior Highway Engineer).',
      },
      { id: 'experience', text: 'At least 20 years of professional experience overall.' },
      { id: 'education', text: 'Education: Degree in Civil Engineering, preferably a Master’s' },
      {
        id: 'languages',
        text: 'Languages and regional experience: Excellent English; Russian and experience in CIS countries preferred',
      },
    ]);
  });

  it('names the titles an assignment counts under only where the position names several', () => {
    const similar = (title: string, eachOfYears: number | null = null): string | undefined =>
      evidenceRequirements({
        ...SILENT,
        title,
        similarAssignments: 3,
        similarAssignmentYears: eachOfYears,
      }).find((entry) => entry.id === 'similar')?.text;
    expect(similar('Bridge Engineer')).toBe('At least 3 similar assignments held in this role.');
    // What stands in brackets says where, and a part that names no job is no title.
    expect(similar('Bridge Engineer (Lot 2) / Expert')).toBe(
      'At least 3 similar assignments held in this role.',
    );
    expect(similar('Team Leader/ Project Manager or Senior Highway Engineer', 2)).toBe(
      'At least 3 similar assignments held under any one of these titles or another title for the same job (Team Leader; Project Manager; Senior Highway Engineer), each of at least 2 years.',
    );
  });

  it('asks about the role alone of a position that states nothing', () => {
    expect(evidenceRequirements(SILENT).map((entry) => entry.id)).toEqual(['role']);
  });

  it('asks the summary of the qualifications only where nothing states them apart', () => {
    const summarised = evidenceRequirements({
      ...SILENT,
      minimumQualifications: 'Engineer with 10 years in hydrogeological investigation',
      similarAssignments: 1,
      similarAssignmentYears: 2,
    });
    expect(summarised).toEqual([
      { id: 'role', text: 'Works or has worked in the role the position names: Geologist' },
      {
        id: 'similar',
        text: 'At least one similar assignment held in this role, each of at least 2 years.',
      },
      {
        id: 'qualifications',
        text: 'Minimum qualifications: Engineer with 10 years in hydrogeological investigation',
      },
    ]);
  });

  it('keys the wording: another wording is another key', () => {
    const key = evidenceRequirementsKey(evidenceRequirements(POSITION));
    expect(key).toMatch(/^v1-[0-9a-f]{8}$/u);
    expect(evidenceRequirementsKey(evidenceRequirements(POSITION))).toBe(key);
    expect(
      evidenceRequirementsKey(evidenceRequirements({ ...POSITION, generalExperienceYears: 15 })),
    ).not.toBe(key);
  });
});

describe('gradeEvidence', () => {
  it('scores what the profile says anything about, by the weights of the fit', () => {
    expect(
      gradeEvidence([
        { requirement: 'role', outcome: 'met' },
        { requirement: 'specific', outcome: 'met' },
        { requirement: 'education', outcome: 'met' },
        { requirement: 'languages', outcome: 'unknown' },
      ]),
    ).toMatchObject({ score: 100, coverage: 0.85 });
    // Half of the specialty: adequacy counts 60 of 85 known, and three quarters of it is shown.
    expect(
      gradeEvidence([
        { requirement: 'role', outcome: 'met' },
        { requirement: 'specific', outcome: 'partial' },
        { requirement: 'education', outcome: 'met' },
      ]).score,
    ).toBe(82);
  });

  it('holds the score of a profile shown to miss a requirement at the cap', () => {
    const short = gradeEvidence([
      { requirement: 'role', outcome: 'met' },
      { requirement: 'specific', outcome: 'met' },
      { requirement: 'experience', outcome: 'unmet' },
      { requirement: 'languages', outcome: 'met' },
    ]);
    expect(short.score).toBe(59);
    // Shown missing ranks below not shown at all.
    const silent = gradeEvidence([
      { requirement: 'role', outcome: 'met' },
      { requirement: 'specific', outcome: 'met' },
      { requirement: 'experience', outcome: 'unknown' },
      { requirement: 'languages', outcome: 'met' },
    ]);
    expect(silent.evidence).toBeGreaterThan(short.evidence);
  });

  it('says nothing was checked of a profile the model found nothing in', () => {
    expect(gradeEvidence([{ requirement: 'role', outcome: 'unknown' }])).toEqual({
      score: 0,
      coverage: 0,
      evidence: 0,
    });
  });
});
