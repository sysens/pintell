import { expertSearchPositionSchema, expertSearchSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  matchPosition,
  MATCHES_PER_POSITION,
  profileOf,
  searchState,
  shownPositions,
  toSearch,
} from './expert-search-view.js';
import { card, part, record } from './testing/search-fakes.js';

const unread = { readAt: null, failureCode: null, lastError: null };

describe('searchState', () => {
  it.each([
    ['awaiting_upload', 'uploading'],
    ['pending', 'processing'],
    ['fetched', 'reading'],
  ] as const)('shows a document that is %s as %s', (status, state) => {
    expect(searchState({ ...unread, status })).toEqual({ state, failureCode: null });
  });

  it('fails a search whose document was refused, with the reason the worker left', () => {
    expect(
      searchState({ ...unread, status: 'rejected', lastError: 'document_too_large: declared' }),
    ).toEqual({ state: 'failed', failureCode: 'document_too_large' });
    expect(searchState({ ...unread, status: 'rejected', lastError: 'something else' })).toEqual({
      state: 'failed',
      failureCode: 'document_rejected',
    });
    expect(searchState({ ...unread, status: 'no_text' })).toEqual({
      state: 'failed',
      failureCode: 'unsupported_document',
    });
  });

  it('lets the reading have the last word', () => {
    const readAt = new Date('2026-11-14T10:05:00.000Z');
    expect(searchState({ ...unread, status: 'fetched', readAt })).toEqual({
      state: 'ready',
      failureCode: null,
    });
    expect(
      searchState({ ...unread, status: 'fetched', readAt, failureCode: 'quota_exhausted' }),
    ).toEqual({ state: 'failed', failureCode: 'quota_exhausted' });
  });
});

describe('shownPositions', () => {
  it('shows a position once, completed from every part of the document that states it', () => {
    const { positions, withheld } = shownPositions([
      part({ title: 'Quantity Surveyor', code: 'K-3', isKeyExpert: true, maxPoints: 20 }),
      part({ title: 'Quantity Surveyor (QS)', staffGroup: 'Key Staff', personMonths: 21 }),
      part({ title: 'Quantity Surveyor (QS)', isKeyExpert: true, generalExperienceYears: 10 }),
    ]);
    expect(positions).toHaveLength(1);
    expect(positions[0]).toMatchObject({
      id: 'p1',
      title: 'Quantity Surveyor',
      code: 'K-3',
      maxPoints: 20,
      personMonths: 21,
      generalExperienceYears: 10,
    });
    expect(withheld).toBe(0);
  });

  it('withholds what the document does not say and counts it', () => {
    const { positions, withheld } = shownPositions([
      part({ title: 'Team Leader' }),
      part({ title: 'Invented Expert', grounding: 'not_found' }),
      part({ title: 'Unquoted Expert', evidenceQuote: ' ' }),
    ]);
    expect(positions.map((position) => position.title)).toEqual(['Team Leader']);
    expect(withheld).toBe(2);
  });

  it('puts key experts first and leaves out the pools nobody is named for', () => {
    const { positions } = shownPositions([
      part({ title: 'Bridge Inspector', isKeyExpert: false }),
      part({ title: 'Road Inspector' }),
      part({ title: 'other non-key Experts', isKeyExpert: false }),
      part({ title: 'Team Leader', isKeyExpert: true }),
      part({ title: 'Materials Engineer', isKeyExpert: true }),
    ]);
    expect(positions.map((position) => [position.id, position.title])).toEqual([
      ['p1', 'Team Leader'],
      ['p2', 'Materials Engineer'],
      ['p3', 'Road Inspector'],
      ['p4', 'Bridge Inspector'],
    ]);
  });
});

describe('toSearch', () => {
  it('counts the positions of a search that was read, and none before', () => {
    const positions = [part({ title: 'Team Leader' }), part({ title: 'Quantity Surveyor' })];
    const ready = toSearch(record({ positions }));
    expect(expertSearchSchema.parse(ready)).toEqual(ready);
    expect(ready).toMatchObject({ state: 'ready', positionsFound: 2 });
    expect(toSearch(record({ positions, readAt: null }))).toMatchObject({
      state: 'reading',
      positionsFound: 0,
    });
  });
});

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
      languages: ['English'],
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
    const others = Array.from({ length: 6 }, () => card({ briefInfo: 'Team Leader, bridges' }));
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
    expect(matched.matches[0]?.factors).toContainEqual({ factor: 'experience', outcome: 'met' });
    expect(matched.matches[1]?.factors).toContainEqual({
      factor: 'experience',
      outcome: 'unknown',
    });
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
});
