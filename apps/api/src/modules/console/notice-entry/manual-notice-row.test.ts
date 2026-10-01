import { manualNoticeInputSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { NOW } from '../testing/console-fakes.js';
import { manualContentHash, manualNoticeWrite, writtenNotice } from './manual-notice-row.js';

const fields = (overrides: object = {}) =>
  manualNoticeInputSchema.parse({
    title: 'Supervision of the Tashkent ring road',
    country: 'Uzbekistan',
    ...overrides,
  });

describe('manualNoticeWrite', () => {
  it('stores the operator’s notice with the worker’s row conventions', () => {
    const input = fields({
      countries: ['Tajikistan', 'Uzbekistan'],
      deadlineDate: '2026-10-15',
      deadlineTime: '17:00',
      estimatedValue: 250000,
      currency: 'USD',
      bodyHtml: '<p>Scope</p><script>alert(1)</script>',
    });
    const { content, contentHash, unclassified } = manualNoticeWrite(input, {
      now: NOW,
      stored: null,
      storedHash: null,
    });
    expect(content).toMatchObject({
      title: 'Supervision of the Tashkent ring road',
      country: 'Uzbekistan',
      countries: ['Uzbekistan', 'Tajikistan'],
      // 17:00 in Tashkent (UTC+5).
      deadlineAt: new Date('2026-10-15T12:00:00.000Z'),
      deadlineTimeZone: 'Asia/Tashkent',
      deadlinePrecision: 'exact',
      deadlineTimeRaw: '17:00',
      estimatedValue: '250000.00',
      currency: 'USD',
      bodyHtml: '<p>Scope</p>',
      bodyRaw: '<p>Scope</p><script>alert(1)</script>',
      funderName: null,
      contentHash,
      lastSyncedAt: NOW,
      contentChangedAt: NOW,
      listingHash: null,
    });
    expect(contentHash).toBe(manualContentHash(input));
    expect(unclassified).toBe(true);
    expect(content).toMatchObject({ category: 'unknown', categorySource: null });
  });

  it('reads the deadline in the zone the operator states', () => {
    const { content } = manualNoticeWrite(
      fields({ deadlineDate: '2026-10-15', deadlineTime: '17:00', deadlineTimeZone: 'UTC' }),
      { now: NOW, stored: null, storedHash: null },
    );
    expect(content.deadlineAt).toEqual(new Date('2026-10-15T17:00:00.000Z'));
  });

  it('labels a direction the operator chose as manual, split only for consulting', () => {
    const consulting = manualNoticeWrite(
      fields({ category: 'consulting', subcategory: 'audit', consultingAudience: 'firm' }),
      { now: NOW, stored: null, storedHash: null },
    );
    expect(consulting.unclassified).toBe(false);
    expect(consulting.content).toMatchObject({
      category: 'consulting',
      categorySource: 'manual',
      subcategory: 'audit',
      consultingAudience: 'firm',
      categoryUpdatedAt: NOW,
    });
  });

  it('keeps a classifier’s label an edit did not touch, and the change time of unchanged content', () => {
    const input = fields({ category: 'construction' });
    const stored = {
      category: 'construction' as const,
      categorySource: 'rules' as const,
      subcategory: null,
      consultingAudience: null,
    };
    const { content } = manualNoticeWrite(input, {
      now: NOW,
      stored,
      storedHash: manualContentHash(input),
    });
    expect(content).not.toHaveProperty('categorySource');
    expect(content).not.toHaveProperty('contentChangedAt');
  });

  it('names the funder only for a funder Pintell does not sync', () => {
    const other = manualNoticeWrite(fields({ source: 'other', funderName: 'UNDP' }), {
      now: NOW,
      stored: null,
      storedHash: null,
    });
    expect(other.content.funderName).toBe('UNDP');
  });

  it('hands follow-up planning the facts it reads', () => {
    const { content } = manualNoticeWrite(fields({ noticeType: 'Invitation for Bids' }), {
      now: NOW,
      stored: null,
      storedHash: null,
    });
    expect(writtenNotice('MAN-1', content)).toEqual({
      id: 'MAN-1',
      noticeType: 'Invitation for Bids',
      deadlineAt: null,
      publishedOn: null,
      countries: ['Uzbekistan'],
      hasBody: false,
    });
  });
});
