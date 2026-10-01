import { describe, expect, it } from 'vitest';

import {
  bankNoticeId,
  bankNumberOfNoticeId,
  isManualNoticeId,
  isNumberedSource,
  noticeIdForBankNumber,
} from '../../enums/notice-ids.js';
import { manualNoticeDuplicatesQuerySchema } from './manual-notice-records.js';
import { manualNoticeInputSchema } from './manual-notices.js';

const minimal = { title: 'Supervision of the Tashkent ring road', country: 'Uzbekistan' };

function issuePaths(body: object): string[] {
  const parsed = manualNoticeInputSchema.safeParse(body);
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join('.'));
}

describe('manualNoticeInputSchema', () => {
  it('needs only a title and a country, and fills every other field with its empty value', () => {
    const parsed = manualNoticeInputSchema.parse(minimal);
    expect(parsed).toMatchObject({
      ...minimal,
      countries: [],
      source: 'other',
      funderName: null,
      bankNoticeNumber: null,
      category: 'unknown',
      opportunityKind: 'current',
      deadlineDate: null,
      estimatedValue: null,
      opportunity: null,
      documentLinks: [],
    });
  });

  it('refuses a notice without a title or a country', () => {
    expect(issuePaths({ country: 'Uzbekistan' })).toEqual(['title']);
    expect(issuePaths({ title: 'Audit', country: '  ' })).toEqual(['country']);
    expect(issuePaths({})).toEqual(expect.arrayContaining(['title', 'country']));
  });

  it('puts each cross-field rule on the field to change', () => {
    expect(issuePaths({ ...minimal, source: 'adb', funderName: 'UNDP' })).toEqual(['funderName']);
    expect(issuePaths({ ...minimal, bankNoticeNumber: '120545' })).toEqual(['bankNoticeNumber']);
    expect(issuePaths({ ...minimal, category: 'works', subcategory: 'audit' })).toContain(
      'category',
    );
    expect(issuePaths({ ...minimal, category: 'supply', subcategory: 'audit' })).toEqual([
      'subcategory',
    ]);
    expect(issuePaths({ ...minimal, deadlineTime: '17:00' })).toEqual(['deadlineDate']);
    expect(issuePaths({ ...minimal, estimatedValue: 1000 })).toEqual(['currency']);
    expect(issuePaths({ ...minimal, currency: 'USD' })).toEqual(['estimatedValue']);
  });

  it('checks the deadline clock, the time zone and the links', () => {
    const dated = { ...minimal, deadlineDate: '2026-10-15' };
    expect(issuePaths({ ...dated, deadlineTime: '25:00' })).toEqual(['deadlineTime']);
    expect(issuePaths({ ...dated, deadlineTimeZone: 'Mars/Olympus' })).toEqual([
      'deadlineTimeZone',
    ]);
    expect(
      issuePaths({ ...dated, deadlineTime: '17:00', deadlineTimeZone: 'Asia/Tashkent' }),
    ).toEqual([]);
    expect(issuePaths({ ...minimal, documentLinks: [{ url: 'javascript:alert(1)' }] })).toEqual([
      'documentLinks.0.url',
    ]);
    expect(
      manualNoticeInputSchema.parse({
        ...minimal,
        documentLinks: [{ url: 'https://a.test/tor.pdf' }],
      }).documentLinks,
    ).toEqual([{ url: 'https://a.test/tor.pdf', kind: 'other', title: null }]);
  });

  it('takes a synced bank with its own number, and an unsynced funder by name', () => {
    expect(issuePaths({ ...minimal, source: 'ebrd', bankNoticeNumber: '51234' })).toEqual([]);
    expect(issuePaths({ ...minimal, source: 'other', funderName: 'UNDP' })).toEqual([]);
  });
});

describe('notice ids of the synced banks', () => {
  it('gives an operator’s bank number the id that bank’s sync writes', () => {
    expect(noticeIdForBankNumber('adb', '120545')).toBe('ADB-CSRN-120545');
    expect(noticeIdForBankNumber('adb', ' adb-csrn-120545 ')).toBe('ADB-CSRN-120545');
    expect(noticeIdForBankNumber('ebrd', '51234')).toBe('EBRD-51234');
    expect(noticeIdForBankNumber('ebrd', 'EBRD-51234')).toBe(bankNoticeId('ebrd', '51234'));
    expect(noticeIdForBankNumber('worldbank', 'OP00459233')).toBe('OP00459233');
    expect(noticeIdForBankNumber('worldbank', '00459233')).toBe('OP00459233');
  });

  it('refuses what is not a number of that bank', () => {
    expect(noticeIdForBankNumber('adb', 'EBRD-51234')).toBeNull();
    expect(noticeIdForBankNumber('worldbank', 'P123456')).toBeNull();
    expect(noticeIdForBankNumber('ebrd', '')).toBeNull();
  });

  it('has no number for AIIB, which keys its notices by content', () => {
    expect(isNumberedSource('aiib')).toBe(false);
    expect(isNumberedSource('ebrd')).toBe(true);
    expect(noticeIdForBankNumber('aiib', '120545')).toBeNull();
    expect(bankNumberOfNoticeId('aiib', 'AIIB-123456789012345678901234')).toBeNull();
  });

  it('reads the number back out of an id, and tells manual ids apart', () => {
    expect(bankNumberOfNoticeId('adb', 'ADB-CSRN-120545')).toBe('120545');
    expect(bankNumberOfNoticeId('adb', 'MAN-7Q2K9D4XWE')).toBeNull();
    expect(isManualNoticeId('MAN-7Q2K9D4XWE')).toBe(true);
    expect(isManualNoticeId('OP00459233')).toBe(false);
  });
});

describe('manualNoticeDuplicatesQuerySchema', () => {
  it('needs a title or a number to look for', () => {
    expect(manualNoticeDuplicatesQuerySchema.safeParse({}).success).toBe(false);
    expect(manualNoticeDuplicatesQuerySchema.safeParse({ q: 'Audit' }).success).toBe(true);
    expect(
      manualNoticeDuplicatesQuerySchema.safeParse({ source: 'adb', number: '120545' }).success,
    ).toBe(true);
  });
});
