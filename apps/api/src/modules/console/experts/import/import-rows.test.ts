import { describe, expect, it } from 'vitest';

import { planRow, type Taken, termsOf } from './import-rows.js';

const CATEGORIES = new Map([['hse-specialist', 'c0ffee00-0000-4000-8000-000000000001']]);

const empty = (): Taken => ({ sources: new Set(), linkedin: new Set() });

const row = {
  fullName: 'Jane  O’Neil',
  categorySlug: 'hse-specialist',
  source: 'sheet',
  sourceRef: '101',
  linkedinUrl: 'https://uk.linkedin.com/in/Jane-ONeil/?trk=people',
  headline: '  HSE Manager |  NEBOSH  ',
  currentTitle: 'HSE Manager',
  company: 'Roads Ltd',
  country: 'Kazakhstan',
};

describe('planRow', () => {
  it('plans a row by the directory’s identity rules and claims its keys', () => {
    const taken = empty();
    const outcome = planRow(row, CATEGORIES, taken);
    expect(outcome.ok && outcome.planned).toMatchObject({
      categoryId: CATEGORIES.get('hse-specialist'),
      // The canonical profile: no country subdomain, no tracking, lower-case slug.
      linkedinUrl: 'https://www.linkedin.com/in/jane-oneil',
      row: { headline: 'HSE Manager | NEBOSH', about: null, experiences: [] },
    });
    expect(outcome.ok && outcome.planned.identityKey).toMatch(/^[0-9a-f]{64}$/u);
    expect(taken.sources.size + taken.linkedin.size).toBe(2);
  });

  it('imports a person once: by source id and by profile link', () => {
    const taken = empty();
    expect(planRow(row, CATEGORIES, taken).ok).toBe(true);
    expect(planRow(row, CATEGORIES, taken)).toEqual({ ok: false, skip: 'duplicate_source' });
    expect(
      planRow({ ...row, sourceRef: '103', fullName: 'Another Person' }, CATEGORIES, taken),
    ).toEqual({
      ok: false,
      skip: 'duplicate_linkedin',
    });
  });

  it('imports a namesake with a profile of their own', () => {
    const taken = empty();
    expect(planRow(row, CATEGORIES, taken).ok).toBe(true);
    const namesake = planRow(
      {
        ...row,
        sourceRef: '102',
        fullName: 'JANE ONEIL',
        linkedinUrl: 'https://www.linkedin.com/in/jane-oneil-2b',
      },
      CATEGORIES,
      taken,
    );
    expect(namesake.ok && namesake.planned.linkedinUrl).toBe(
      'https://www.linkedin.com/in/jane-oneil-2b',
    );
  });

  it('keeps the person when the link is not a profile, without the link', () => {
    const outcome = planRow(
      { ...row, linkedinUrl: 'https://www.linkedin.com/company/roads-ltd' },
      CATEGORIES,
      empty(),
    );
    expect(outcome.ok && outcome.planned.linkedinUrl).toBeNull();
  });

  it('refuses a row it cannot file', () => {
    expect(planRow({ ...row, categorySlug: 'astronaut' }, CATEGORIES, empty())).toEqual({
      ok: false,
      skip: 'unknown_category',
    });
    expect(planRow({ ...row, fullName: '—' }, CATEGORIES, empty())).toEqual({
      ok: false,
      skip: 'no_name_key',
    });
    expect(planRow({ fullName: 'No Source' }, CATEGORIES, empty())).toEqual({
      ok: false,
      skip: 'invalid',
    });
  });
});

describe('termsOf', () => {
  it('names every vocabulary value once, folded as the directory folds it', () => {
    const outcome = planRow(
      {
        ...row,
        experiences: [
          {
            title: 'hse  manager',
            company: 'Roads Ltd',
            country: 'Kazakhstan',
            startDate: '2019-03-01',
          },
        ],
        educations: [{ institution: 'University of Leeds', degree: 'master' }],
        languages: [{ name: 'English', proficiency: 'native' }],
        certificates: [{ name: 'NEBOSH IGC', issuer: 'NEBOSH' }],
      },
      CATEGORIES,
      empty(),
    );
    const terms = outcome.ok ? termsOf(outcome.planned.row) : [];
    expect(terms.map((term) => `${term.kind}:${term.key}`).sort()).toEqual([
      'certificate:nebosh igc',
      'job:hse manager',
      'language:english',
      'organization:nebosh',
      'organization:roads ltd',
      'organization:university of leeds',
      'region:kazakhstan',
    ]);
  });
});
