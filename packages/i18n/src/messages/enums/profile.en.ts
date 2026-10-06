import type { ProfilePriority, ProfileSection, ProfileVocabularyName } from '@pintell/contracts';

import { vocabListsEn } from './vocab-lists.en.js';
import { vocabSectorsEn, type VocabularyLabels } from './vocab-sectors.en.js';

interface ProfileEnumLabels {
  readonly profileSection: Readonly<Record<ProfileSection, string>>;
  readonly profilePriority: Readonly<Record<ProfilePriority, string>>;
  readonly vocab: VocabularyLabels<ProfileVocabularyName>;
}

/**
 * The company profile's sections (M3 A–J), onboarding priorities, and the
 * label of every code of every controlled vocabulary (`vocab.<name>.<code>`).
 */
export const profileEnumsEn = {
  profileSection: {
    legal: 'Legal details',
    registrations: 'Registration with bank portals',
    financials: 'Financial details',
    projects: 'Projects',
    staff: 'Staff',
    certificates: 'Certificates and quality systems',
    integrity: 'Integrity and conflict of interest',
    languages: 'Working languages',
    other: 'Other details',
  },
  profilePriority: { P1: 'Required', P2: 'Recommended', P3: 'Later' },
  vocab: { ...vocabSectorsEn, ...vocabListsEn },
} as const satisfies ProfileEnumLabels;
