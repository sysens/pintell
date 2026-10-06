import {
  type AccountType,
  profileCollectionsFor,
  profileScalarFieldsFor,
  type ProfileValue,
  type VendorProfile,
} from '@pintell/contracts';

import { editorSections } from '@/lib/profile/sections';

/** How much of the profile an account of its type has answered. */
export interface Completeness {
  /** Answered items: the four basics, each single value, each collection. */
  declared: number;
  total: number;
  /** `declared / total`, rounded to a whole percent. */
  percent: number;
  /** Editor sections answered in full, as the profile's own navigation counts them. */
  sections: { done: number; total: number };
}

/**
 * A value that answers its question. An amount without a currency does not:
 * it cannot be compared with a threshold, exactly as the editor counts it.
 */
function answered(value: ProfileValue | undefined): boolean {
  if (value === undefined || value === null) {
    return false;
  }
  if (typeof value === 'string') {
    return value.trim() !== '';
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (typeof value === 'object') {
    return value.currency !== '';
  }
  return true;
}

/**
 * Profile completeness for the dashboard, over the fields the account's own
 * editor offers (a company's or an expert's). A collection counts once it
 * says "none" or lists a record: an empty answer is still an answer.
 */
export function profileCompleteness(profile: VendorProfile, type: AccountType): Completeness {
  const basics = [
    profile.name.trim() !== '',
    profile.country !== null,
    profile.sectors.length > 0,
    profile.countries.length > 0,
  ];
  const scalars = profileScalarFieldsFor(type).map((spec) =>
    answered(profile.capability.scalars[spec.key]),
  );
  const collections = profileCollectionsFor(type).map(
    (spec) => profile.capability.collections[spec.entity] !== undefined,
  );
  const items = [...basics, ...scalars, ...collections];
  const declared = items.filter(Boolean).length;
  // The editor's own sections: a company's M3 sections, an expert's values and collections.
  const sections = [
    basics.every(Boolean),
    ...editorSections(type).map(
      (section) =>
        section.scalars.every((spec) => answered(profile.capability.scalars[spec.key])) &&
        section.collections.every(
          (spec) => profile.capability.collections[spec.entity] !== undefined,
        ),
    ),
  ];
  return {
    declared,
    total: items.length,
    percent: items.length === 0 ? 0 : Math.round((declared / items.length) * 100),
    sections: { done: sections.filter(Boolean).length, total: sections.length },
  };
}
