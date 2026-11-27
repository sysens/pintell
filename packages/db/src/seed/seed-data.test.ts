import { CANONICAL_REQUIREMENT_KEYS } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { EXPERT_CATEGORIES, expertCategoryRows } from './expert-categories.js';
import { INITIAL_QUOTA_POLICY } from './quota-policy.js';
import { REQUIREMENT_KEY_LABELS, requirementKeyRows } from './requirement-keys.js';
import { EXPERT_TAXONOMY, expertFamilyRows, expertRoleRows } from './taxonomy/index.js';
import type { LocalizedName } from './types.js';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// Uzbek text uses ‘ (U+2018) and ’ (U+2019); an ASCII apostrophe or a
// look-alike (U+02BB, U+0060) would split search and sorting into two spellings.
const UZBEK_APOSTROPHE_LOOKALIKES = /['`ʻʼ]/;
const CYRILLIC = /[А-Яа-яЁё]/;

function expectLocalized(name: LocalizedName): void {
  expect(name.en.trim()).not.toBe('');
  expect(name.uz.trim()).not.toBe('');
  expect(name.ru.trim()).not.toBe('');
  expect(name.uz).not.toMatch(UZBEK_APOSTROPHE_LOOKALIKES);
  expect(name.uz).not.toMatch(CYRILLIC);
  expect(name.ru).toMatch(CYRILLIC);
}

describe('expert taxonomy', () => {
  const families = expertFamilyRows();
  const roles = expertRoleRows();

  it('has the five families and 36 roles of the legacy fixture', () => {
    expect(families).toHaveLength(5);
    expect(roles).toHaveLength(36);
    expect(EXPERT_TAXONOMY.map((family) => family.roles.length)).toEqual([6, 6, 6, 12, 6]);
  });

  it('keeps every slug unique and well formed', () => {
    const slugs = [...families, ...roles].map((row) => row.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(SLUG);
    }
  });

  it('is exactly two levels deep: families have no parent, every role sits under a family', () => {
    const familySlugs = new Set(families.map((family) => family.slug));
    for (const family of families) {
      expect(family.parentSlug).toBeNull();
      expect(family.signalTerms).toEqual([]);
    }
    for (const role of roles) {
      expect(role.parentSlug).not.toBeNull();
      expect(familySlugs.has(role.parentSlug ?? '')).toBe(true);
    }
  });

  it('numbers positions 1…n in list order at both levels', () => {
    expect(families.map((family) => family.position)).toEqual([1, 2, 3, 4, 5]);
    for (const family of EXPERT_TAXONOMY) {
      const positions = roles
        .filter((role) => role.parentSlug === family.slug)
        .map((role) => role.position);
      expect(positions).toEqual(family.roles.map((_, index) => index + 1));
    }
  });

  it('names every node in English, Uzbek (Latin) and Russian', () => {
    for (const family of EXPERT_TAXONOMY) {
      expectLocalized(family.name);
      for (const role of family.roles) {
        expectLocalized(role.name);
      }
    }
  });

  it('keeps the fixture anchors: first family, first role and its signal terms', () => {
    expect(families[0]?.slug).toBe('project-management');
    expect(roles[0]).toMatchObject({
      slug: 'team-leader',
      parentSlug: 'project-management',
      signalTerms: ['Team Leader', 'TL', 'QCBS', 'PIU', 'PMU'],
    });
  });
});

describe('expert categories', () => {
  const rows = expertCategoryRows();

  it('seeds the 15 legacy categories and the 66 role seats with unique slugs', () => {
    expect(rows).toHaveLength(81);
    const slugs = rows.map((row) => row.slug);
    expect(new Set(slugs).size).toBe(81);
    for (const slug of slugs) {
      expect(slug).toMatch(SLUG);
    }
  });

  it('keeps the legacy order with positions stepping by ten', () => {
    expect(rows.map((row) => row.position)).toEqual(rows.map((_, index) => (index + 1) * 10));
    expect(rows[0]?.nameEn).toBe('Team Leader / Project Manager');
    expect(rows[14]?.nameEn).toBe('Fire & Life Safety Engineer');
    expect(rows[15]?.nameEn).toBe('Deputy / Alternate Team Leader');
    expect(rows.at(-1)?.nameEn).toBe('Independent E&S Panel Expert');
  });

  it('names every category in all three languages', () => {
    for (const category of EXPERT_CATEGORIES) {
      expectLocalized(category.name);
    }
  });
});

describe('requirement keys', () => {
  const rows = requirementKeyRows();

  it('covers the canonical list exactly, in order', () => {
    expect(rows.map((row) => row.key)).toEqual([...CANONICAL_REQUIREMENT_KEYS]);
    expect(Object.keys(REQUIREMENT_KEY_LABELS).sort()).toEqual(
      [...CANONICAL_REQUIREMENT_KEYS].sort(),
    );
  });

  it('marks every seeded key canonical and labels it in three languages', () => {
    for (const row of rows) {
      expect(row.isCanonical).toBe(true);
      expect(row.description?.trim()).not.toBe('');
      expectLocalized({ en: row.labelEn, uz: row.labelUz, ru: row.labelRu });
    }
  });
});

describe('quota policy', () => {
  it('seeds the singleton row with the agreed limits', () => {
    expect(INITIAL_QUOTA_POLICY).toEqual({
      id: 1,
      defaultMonthlyTokens: 500_000,
      planLimits: { trial: 200_000, standard: 500_000, enterprise: 3_000_000 },
    });
  });
});
