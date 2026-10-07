import {
  type AccountType,
  PROFILE_SECTIONS,
  type ProfileCollectionSpec,
  profileCollectionsFor,
  profileScalarFieldsFor,
  type ProfileScalarSpec,
  type ProfileSection,
} from '@pintell/contracts';

import { profileAnchor } from './anchors';

/** Anchor ids of the editor's parts that are not M3 sections or collections. */
export const PROFILE_SECTION_IDS = {
  basics: 'profile-basics',
  scalars: 'profile-scalars',
  evidence: 'profile-evidence',
  partners: 'profile-partners',
} as const;

/** M3 section H: the JV partners, kept beside the profile rather than in it. */
export const PARTNERS_LETTER = 'H';

/** The M3 Notes letter of each section; H (JV partners) has its own editor. */
export const SECTION_LETTERS: Readonly<Record<ProfileSection, string | null>> = {
  legal: 'A',
  registrations: 'B',
  financials: 'C',
  projects: 'D',
  staff: 'E',
  certificates: 'F',
  integrity: 'G',
  languages: 'I',
  other: null,
};

export interface EditorSection {
  /** Anchor id of the section on the page. */
  id: string;
  /** The M3 section; null for an expert's card of values or of one collection. */
  section: ProfileSection | null;
  scalars: readonly ProfileScalarSpec[];
  collections: readonly ProfileCollectionSpec[];
}

function companySections(): EditorSection[] {
  const scalars = profileScalarFieldsFor('company');
  const collections = profileCollectionsFor('company');
  return PROFILE_SECTIONS.map((section) => ({
    id: profileAnchor.section(section),
    section,
    scalars: scalars.filter((spec) => (spec.section ?? 'other') === section),
    collections: collections.filter((spec) => (spec.section ?? 'other') === section),
  })).filter((entry) => entry.scalars.length > 0 || entry.collections.length > 0);
}

function expertSections(): EditorSection[] {
  return [
    {
      id: PROFILE_SECTION_IDS.scalars,
      section: null,
      scalars: profileScalarFieldsFor('expert'),
      collections: [],
    },
    ...profileCollectionsFor('expert').map((spec) => ({
      id: profileAnchor.collection(spec.entity),
      section: null,
      scalars: [],
      collections: [spec],
    })),
  ];
}

const SECTIONS: Readonly<Record<AccountType, readonly EditorSection[]>> = {
  company: companySections(),
  expert: expertSections(),
};

/**
 * The editor's sections after the basics, in page order (stable arrays). A
 * company's are the M3 sections A–J, each holding its single values and its
 * record collections, so the firm fills the profile in the order the M3
 * Notes lay it out; an expert's are one card of values and one per
 * collection, as a person reads their own record.
 */
export function editorSections(accountType: AccountType): readonly EditorSection[] {
  return SECTIONS[accountType];
}
