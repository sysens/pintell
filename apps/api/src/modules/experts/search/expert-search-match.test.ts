import { expertSearchPositionSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  MATCHES_PER_POSITION,
  historiesOf,
  matchPosition,
  profileOf,
  shownPositions,
} from './expert-search-view.js';
import { card, part } from './testing/search-fakes.js';

describe('matchPosition', () => {
  const [position] = shownPositions([
    part({
      title: 'Team Leader / Engineer’s Representative',
      generalExperienceYears: 15,
      education: 'MSc in Civil Engineering',
      languageRequirements: 'Fluent English',
    }),
  ]).positions;
  const seat = {
    id: '0190a5f4-7b2c-7d3e-8f41-0000000000c1',
    slug: 'team-leader-project-manager',
    name: { en: 'TL', uz: 'TL', ru: 'TL' },
  };

  it('reads a profile from its headline, its jobs, its years, its degree and its languages', () => {
    expect(
      profileOf(
        card({
          briefInfo: 'Team Leader at Roads Ltd',
          jobs: [{ id: '0190a5f4-7b2c-7d3e-8f41-0000000000d1', name: 'Resident Engineer' }],
          experienceYears: 18,
          degree: { degree: 'master', institution: null, fieldOfStudy: null },
          languages: [
            {
              language: { id: '0190a5f4-7b2c-7d3e-8f41-0000000000d2', name: 'English' },
              level: null,
              proficiency: null,
            },
          ],
        }),
      ),
    ).toEqual({
      titles: ['Team Leader at Roads Ltd', 'Resident Engineer'],
      experienceYears: 18,
      degree: 'master',
      fieldsOfStudy: [],
      languages: [{ name: 'English', proficiency: null }],
      engagements: [],
    });
  });

  it('reads the engagements and the fields of study a card only sums up', () => {
    const expert = card({
      degree: { degree: 'master', institution: null, fieldOfStudy: 'Civil Engineering' },
    });
    const histories = historiesOf({
      periods: [
        {
          expertId: expert.id,
          startDate: '2010-01-01',
          endDate: null,
          jobId: null,
          jobName: 'Highway Engineer',
          companyId: null,
          companyName: null,
          regionId: null,
          regionName: 'Kazakhstan',
        },
      ],
      degrees: [
        {
          expertId: expert.id,
          degree: 'bachelor',
          fieldOfStudy: 'Road Construction',
          institutionId: null,
          institutionName: null,
        },
        {
          expertId: expert.id,
          degree: 'master',
          fieldOfStudy: 'Civil Engineering',
          institutionId: null,
          institutionName: null,
        },
      ],
    });
    expect(profileOf(expert, histories.get(expert.id))).toMatchObject({
      fieldsOfStudy: ['Civil Engineering', 'Road Construction'],
      engagements: [
        { title: 'Highway Engineer', region: 'Kazakhstan', startDate: '2010-01-01', endDate: null },
      ],
    });
  });

  it('shows the best fits of the seat first, by what their profiles show', () => {
    if (position === undefined) {
      throw new Error('fixture');
    }
    const confirmed = card({
      fullName: 'Zoe Confirmed',
      briefInfo: 'Team Leader, road supervision',
      experienceYears: 20,
      degree: { degree: 'master', institution: null, fieldOfStudy: null },
    });
    const headline = card({ fullName: 'Adam Headline', briefInfo: 'Team Leader' });
    const junior = card({
      fullName: 'Bob Junior',
      briefInfo: 'Team Leader',
      experienceYears: 4,
    });
    const others = Array.from({ length: MATCHES_PER_POSITION - 1 }, () =>
      card({ briefInfo: 'Team Leader, bridges' }),
    );
    const matched = matchPosition(position, {
      seat,
      total: 240,
      cards: [junior, ...others, headline, confirmed],
    });
    expect(expertSearchPositionSchema.parse(matched)).toEqual(matched);
    expect(matched.seat).toEqual(seat);
    expect(matched.candidates).toBe(240);
    expect(matched.matches).toHaveLength(MATCHES_PER_POSITION);
    expect(matched.matches.slice(0, 2).map((match) => match.expert.fullName)).toEqual([
      'Zoe Confirmed',
      'Adam Headline',
    ]);
    expect(matched.matches[0]).toMatchObject({ score: 100 });
    expect(matched.matches[0]?.factors).toContainEqual(
      expect.objectContaining({ factor: 'experience', outcome: 'met', asked: 15, held: 20 }),
    );
    expect(matched.matches[1]?.factors).toContainEqual(
      expect.objectContaining({ factor: 'experience', outcome: 'unknown' }),
    );
    // Shown to lack the years: after every expert only known by a headline.
    expect(matched.matches.map((match) => match.expert.fullName)).not.toContain('Bob Junior');
  });

  it('shows a position no seat of the directory fills, with nobody under it', () => {
    if (position === undefined) {
      throw new Error('fixture');
    }
    expect(matchPosition(position, undefined)).toMatchObject({
      seat: null,
      matches: [],
      candidates: 0,
    });
  });
  it('scores by the weights the Data Sheet gives the three sub-criteria', () => {
    if (position === undefined) {
      throw new Error('fixture');
    }
    // Twelve of the fifteen years asked: short in the general qualifications, which this Data Sheet weighs less.
    const pool = {
      seat,
      total: 1,
      cards: [card({ briefInfo: 'Team Leader', experienceYears: 12 })],
    };
    const score = (weights?: { general: number; adequacy: number; region: number }) =>
      matchPosition(position, pool, weights === undefined ? {} : { weights }).matches[0]?.score;
    expect([score(), score({ general: 10, adequacy: 80, region: 10 })]).toEqual([94, 98]);
  });
});
