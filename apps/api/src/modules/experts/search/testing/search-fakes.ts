import {
  EMPTY_POSITION_PROFILE,
  type ExpertDirectoryCard,
  type StoredSearchPosition,
} from '@pintell/contracts';

import type { SearchRecord, SeatRow } from '../expert-searches.repository.js';

export const ORG = 'org_own';
export const SEARCH_ID = '0190a5f4-7b2c-7d3e-8f41-00000000aaaa';
export const DOCUMENT_ID = '0190a5f4-7b2c-7d3e-8f41-00000000bbbb';

/** One part of a position as a reading stores it; override what a test varies. */
export function part(overrides: Partial<StoredSearchPosition> = {}): StoredSearchPosition {
  return {
    title: 'Team Leader',
    roleSlug: null,
    count: 1,
    isMandatory: true,
    minimumQualifications: null,
    personMonths: null,
    assessment: null,
    ...EMPTY_POSITION_PROFILE,
    evidenceQuote: 'Position K-1: Team Leader',
    grounding: 'verified',
    ...overrides,
  };
}

/** A search that was read; override the state a test is about. */
export function record(overrides: Partial<SearchRecord> = {}): SearchRecord {
  return {
    id: SEARCH_ID,
    documentId: DOCUMENT_ID,
    title: 'RFP Supervision',
    filename: 'RFP Supervision.pdf',
    status: 'fetched',
    sizeBytes: 2048,
    contentType: 'application/pdf',
    lastError: null,
    textSource: 'extracted',
    textIncomplete: false,
    readAt: new Date('2026-11-14T10:05:00.000Z'),
    failureCode: null,
    positions: [],
    confirmations: {},
    groupWeights: null,
    createdAt: new Date('2026-11-14T10:00:00.000Z'),
    ...overrides,
  };
}

let serial = 0;

/** A directory card; the id is unique per call unless given. */
export function card(overrides: Partial<ExpertDirectoryCard> = {}): ExpertDirectoryCard {
  serial += 1;
  return {
    id: `0190a5f4-7b2c-7d3e-8f41-${String(serial).padStart(12, '0')}`,
    fullName: `Expert ${serial}`,
    photoUrl: null,
    briefInfo: null,
    category: null,
    roles: [],
    experienceYears: null,
    updatedAt: '2026-11-01T00:00:00.000Z',
    jobs: [],
    skills: [],
    languages: [],
    latestJob: null,
    degree: null,
    linkedinUrl: null,
    ...overrides,
  };
}

/** A seat nobody is filed under, and the related seat its positions are filled from as well. */
export const SOCIAL_SEAT: SeatRow = {
  id: '0190a5f4-7b2c-7d3e-8f41-0000000000c2',
  slug: 'gender-social-development-specialist',
  nameEn: 'Gender / Social Development Specialist',
  nameUz: '',
  nameRu: '',
};
export const ENVIRONMENT_SEAT: SeatRow = {
  id: '0190a5f4-7b2c-7d3e-8f41-0000000000c3',
  slug: 'environmental-social-expert',
  nameEn: 'Environmental & Social Expert',
  nameUz: '',
  nameRu: '',
};

export const TEAM_LEADER_SEAT: SeatRow = {
  id: '0190a5f4-7b2c-7d3e-8f41-0000000000c1',
  slug: 'team-leader-project-manager',
  nameEn: 'Team Leader / Project Manager',
  nameUz: 'Jamoa rahbari',
  nameRu: 'Руководитель группы',
};
/** The deputy's own seat; each of the two is filled from the other as well. */
export const DEPUTY_SEAT: SeatRow = {
  id: '0190a5f4-7b2c-7d3e-8f41-0000000000c4',
  slug: 'deputy-team-leader',
  nameEn: 'Deputy Team Leader',
  nameUz: '',
  nameRu: '',
};
