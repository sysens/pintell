import { describe, expect, it } from 'vitest';

import {
  canonicalLinkedinUrl,
  categorySlug,
  expertNameKey,
  roleAliases,
  termKey,
} from './identity.js';
import { roleForJob } from './terms.service.js';

describe('canonicalLinkedinUrl (legacy linkedin.py)', () => {
  it.each([
    'linkedin.com/in/Jane-Doe',
    'https://www.linkedin.com/in/jane-doe/',
    'https://uz.linkedin.com/in/jane-doe?originalSubdomain=uz',
    'https://www.linkedin.com/in/jane-doe/?trk=public_profile_browsemap',
    'https://www.linkedin.com/in/jane-doe/details/experience/',
    '  http://LINKEDIN.com/in/JANE-DOE#top ',
  ])('folds %s onto one profile', (raw) => {
    expect(canonicalLinkedinUrl(raw)).toEqual({
      ok: true,
      url: 'https://www.linkedin.com/in/jane-doe',
    });
  });

  it('keeps the older /pub/ form', () => {
    expect(canonicalLinkedinUrl('https://www.linkedin.com/pub/jane-doe/1/2/3')).toEqual({
      ok: true,
      url: 'https://www.linkedin.com/pub/jane-doe',
    });
  });

  it.each([
    ['https://example.com/in/jane-doe', 'not_linkedin'],
    ['https://notlinkedin.com/in/jane-doe', 'not_linkedin'],
    ['https://www.linkedin.com/company/acme', 'not_a_profile'],
    ['https://www.linkedin.com/in/', 'not_a_profile'],
    ['https://user:secret@www.linkedin.com/in/jane', 'malformed'],
    ['javascript:alert(1)', 'malformed'],
  ] as const)('rejects %s (%s)', (raw, reason) => {
    expect(canonicalLinkedinUrl(raw)).toEqual({ ok: false, reason });
  });
});

describe('expertNameKey (legacy expert_name_key)', () => {
  it('ignores case, spacing, punctuation and compatibility forms', () => {
    const key = expertNameKey("Jane  O'Neil");
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(expertNameKey('JANE ONEIL')).toBe(key);
    expect(expertNameKey('ｊａｎｅ　ｏｎｅｉｌ')).toBe(key);
    expect(expertNameKey('Jane Neil')).not.toBe(key);
  });

  it('keeps Cyrillic and folds ß like Python casefold', () => {
    expect(expertNameKey('Иван Петров')).toBe(expertNameKey('иван-петров'));
    expect(expertNameKey('Strauß')).toBe(expertNameKey('STRAUSS'));
  });

  it('has no key for a name without letters or digits', () => {
    expect(expertNameKey(' -- ')).toBeNull();
  });
});

describe('vocabulary keys', () => {
  it('folds case and spacing but keeps punctuation', () => {
    expect(termKey('  World   Bank ')).toBe('world bank');
    expect(termKey('C#')).not.toBe(termKey('C++'));
  });

  it('files a job under the role whose alias it matches', () => {
    expect(roleAliases('Team Leader / Project Director')).toEqual([
      'team leader',
      'project director',
    ]);
    const roles = [
      {
        slug: 'team-leader',
        nameEn: 'Team Leader / Project Director',
        nameUz: 'Jamoa rahbari',
        nameRu: 'Руководитель группы',
      },
    ];
    expect(roleForJob(termKey('project  director'), roles)).toBe('team-leader');
    expect(roleForJob(termKey('Руководитель группы'), roles)).toBe('team-leader');
    expect(roleForJob(termKey('Accountant'), roles)).toBeNull();
  });

  it('slugs category names, with a fallback for names without letters', () => {
    expect(categorySlug('MEP Engineer', 'x1')).toBe('mep-engineer');
    expect(categorySlug('Инженер-геотехник', 'x1')).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(categorySlug('—', 'x1')).toBe('category-x1');
  });
});
