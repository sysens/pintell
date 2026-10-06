import {
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
  PROFILE_VOCABULARIES,
  type ProfileVocabularyName,
} from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { flatten } from './__fixtures__/flatten.js';
import { getMessages } from './catalogues.js';

const LOCALES = ['en', 'uz', 'ru'] as const;
const VOCABULARIES = Object.keys(PROFILE_VOCABULARIES).filter(
  (name): name is ProfileVocabularyName => name in PROFILE_VOCABULARIES,
);

/** The message paths one locale defines, for membership checks. */
function paths(locale: (typeof LOCALES)[number]): ReadonlySet<string> {
  return new Set(flatten(getMessages(locale)).keys());
}

describe('profile vocabularies', () => {
  it.each(LOCALES)('%s labels exactly the codes of every vocabulary', (locale) => {
    const known = [...paths(locale)];
    for (const vocabulary of VOCABULARIES) {
      const prefix = `enums.vocab.${vocabulary}.`;
      const labelled = known.filter((path) => path.startsWith(prefix));
      expect(
        labelled.map((path) => path.slice(prefix.length)).sort(),
        `${locale}.${vocabulary}`,
      ).toEqual([...PROFILE_VOCABULARIES[vocabulary]].sort());
    }
  });
});

describe('profile field names', () => {
  it.each(LOCALES)('%s names every value and record field the editors offer', (locale) => {
    const known = paths(locale);
    const missing: string[] = [];
    for (const spec of PROFILE_SCALAR_FIELDS) {
      if (spec.legacy === true) {
        continue;
      }
      const path =
        spec.appliesTo === 'expert'
          ? `webProfile.expert.scalarField.${spec.key}`
          : `webProfile.scalarField.${spec.key}`;
      if (!known.has(path)) {
        missing.push(path);
      }
    }
    for (const spec of PROFILE_COLLECTIONS) {
      const candidates = [
        `webProfile.collections.${spec.entity}.title`,
        `consoleOrganizations.vendorProfile.collection.${spec.entity}`,
        ...spec.fields.flatMap((field) => [
          `webProfile.recordField.${spec.entity}.${field.key}`,
          `consoleOrganizations.vendorProfile.recordField.${spec.entity}.${field.key}`,
        ]),
      ];
      missing.push(...candidates.filter((path) => !known.has(path)));
    }
    expect(missing).toEqual([]);
  });

  it('names every M3 section and priority', () => {
    const known = paths('en');
    for (const name of ['legal', 'projects', 'integrity', 'languages']) {
      expect(known.has(`enums.profileSection.${name}`)).toBe(true);
      expect(known.has(`webProfile.sections.hint.${name}`)).toBe(true);
    }
    expect(getMessages('uz').enums.profilePriority.P1).toBe('Majburiy');
    expect(getMessages('ru').enums.profilePriority.P1).toBe('Обязательно');
  });
});
