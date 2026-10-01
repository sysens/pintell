import type { ArmHit, HitRow } from '../retrieval/hit-row.js';

/** A notice-body hit; override what a test is about. */
export function hitRow(overrides: Partial<HitRow> & { id: string }): HitRow {
  return {
    sourceType: 'notice',
    noticeId: `N-${overrides.id}`,
    documentId: null,
    ownerOrganizationId: null,
    page: null,
    charStart: 0,
    charEnd: 120,
    headingPath: null,
    // Under eight distinct words, so selection never treats two fixtures as copies unless a test says so.
    text: `Passage ${overrides.id} on canals.`,
    isAward: false,
    category: 'construction',
    subcategory: null,
    noticeTitle: `Notice ${overrides.id}`,
    projectName: null,
    noticeType: 'Invitation for Bids',
    deadlineAt: new Date('2026-12-01T12:00:00Z'),
    documentTitle: null,
    documentFilename: null,
    ...overrides,
  };
}

export function denseHit(id: string, similarity: number, overrides: Partial<HitRow> = {}): ArmHit {
  return { row: hitRow({ id, ...overrides }), similarity, viaReference: false };
}

export function lexicalHit(id: string, overrides: Partial<HitRow> = {}, viaReference = false): ArmHit {
  return { row: hitRow({ id, ...overrides }), similarity: null, viaReference };
}

/** Before every deadline in these fixtures unless a test says otherwise. */
export const NOW = new Date('2026-09-24T09:00:00Z');
