import { EMPTY_POSITION_PROFILE, type StoredSearchPosition } from '@pintell/contracts';

/** A position as a search stores it: a verified Team Leader unless a test says otherwise. */
export function storedPosition(overrides: Partial<StoredSearchPosition> = {}): StoredSearchPosition {
  return {
    title: 'Team Leader',
    roleSlug: null,
    count: 1,
    isMandatory: true,
    minimumQualifications: null,
    personMonths: null,
    assessment: null,
    ...EMPTY_POSITION_PROFILE,
    isTeamLeader: true,
    evidenceQuote: 'Position K-1: Team Leader',
    grounding: 'verified',
    ...overrides,
  };
}
