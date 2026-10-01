import { describe, expect, it } from 'vitest';

import { type FollowUpFlags, planNoticeFollowUps, type WrittenNotice } from './follow-ups.js';

const now = new Date('2026-09-24T08:00:00.000Z');
const OFF: FollowUpFlags = {
  harvest: true,
  indexing: false,
  extraction: false,
  focusCountryGroup: 'cis_plus',
};
const open: WrittenNotice = {
  id: 'MAN-7Q2K9D4XWE',
  noticeType: 'Request for Expression of Interest',
  deadlineAt: new Date('2026-10-15T12:00:00.000Z'),
  publishedOn: '2026-09-20',
  countries: ['Uzbekistan'],
  hasBody: true,
};

describe('planNoticeFollowUps', () => {
  it('plans the free follow-ups of a new notice while the paid switches are off', () => {
    expect(planNoticeFollowUps({ created: [open], updated: [] }, { now, flags: OFF })).toEqual({
      parseAwards: false,
      discoverLinks: true,
      instantDigest: true,
      indexNoticeIds: [],
      extractNoticeIds: [],
      classifyNoticeIds: [],
    });
  });

  it('indexes every written notice and extracts only new open focus opportunities', () => {
    const flags = { ...OFF, indexing: true, extraction: true };
    const abroad = { ...open, id: 'MAN-2', countries: ['India'] };
    const edited = { ...open, id: 'MAN-3' };
    const plan = planNoticeFollowUps(
      { created: [open, abroad], updated: [edited] },
      { now, flags },
    );
    expect(plan.indexNoticeIds).toEqual(['MAN-7Q2K9D4XWE', 'MAN-2', 'MAN-3']);
    expect(plan.extractNoticeIds).toEqual(['MAN-7Q2K9D4XWE']);
  });

  it('classifies what the caller left unclassified, and sends no digest for an edit', () => {
    const award = { ...open, noticeType: 'Contract Award' };
    const plan = planNoticeFollowUps(
      { created: [], updated: [award], unclassified: [award.id, award.id] },
      { now, flags: { ...OFF, harvest: false } },
    );
    expect(plan).toMatchObject({
      parseAwards: true,
      discoverLinks: false,
      instantDigest: false,
      classifyNoticeIds: [award.id],
    });
  });
});
