import { describe, expect, it } from 'vitest';

import {
  daysUntilDeadline,
  isActionable,
  isAward,
  isBiddingOpen,
  isClosedByIssuer,
  isFocus,
  isOpen,
  isOpportunity,
  tenderStage,
  type FocusFields,
} from './focus.js';
import {
  CIS_PLUS_COUNTRIES,
  anyInGroup,
  canonicalCountry,
  groupCountries,
  ingestScope,
  isInGroup,
  primaryCountry,
} from './regions.js';

const NOW = new Date('2026-09-24T10:00:00Z');
const inDays = (days: number): Date => new Date(NOW.getTime() + days * 86_400_000);

describe('country groups', () => {
  it('holds the CIS states and Afghanistan', () => {
    const names = groupCountries('cis_plus');
    for (const expected of ['Uzbekistan', 'Kazakhstan', 'Armenia', 'Afghanistan']) {
      expect(names).toContain(expected);
    }
    expect(names).toHaveLength(CIS_PLUS_COUNTRIES.length);
  });

  it('answers null for an unknown group, never everything', () => {
    expect(groupCountries('atlantis')).toBeNull();
    expect(isInGroup('Uzbekistan', 'atlantis')).toBe(false);
  });

  it('resolves upstream spellings', () => {
    expect(canonicalCountry('Kyrgyzstan')).toBe('Kyrgyz Republic');
    expect(canonicalCountry('Russia')).toBe('Russian Federation');
    expect(canonicalCountry('Türkiye')).toBe('Turkiye');
    expect(isInGroup('Kyrgyzstan')).toBe(true);
    expect(isInGroup('Kenya')).toBe(false);
  });

  it('finds a multi-country notice under any of its countries', () => {
    expect(anyInGroup(['Mongolia', 'Uzbekistan'])).toBe(true);
    expect(anyInGroup([])).toBe(false);
  });
});

describe('ingestScope', () => {
  it('restricts storage to the group', () => {
    const scope = ingestScope('cis_plus');
    expect(scope.restricted).toBe(true);
    if (scope.restricted) {
      expect(scope.allows(['Kyrgyzstan'])).toBe(true);
      expect(scope.allows(['Kenya'])).toBe(false);
    }
  });

  it('widens instead of emptying the mirror on an unknown group', () => {
    // A typo must not look like an upstream outage.
    expect(ingestScope('cis_pluss')).toEqual({ restricted: false, unknownGroup: 'cis_pluss' });
    expect(ingestScope(null)).toEqual({ restricted: false, unknownGroup: null });
  });
});

describe('primaryCountry', () => {
  it('prefers the in-group member of a regional assignment', () => {
    expect(primaryCountry(['Mongolia', 'Regional', 'Uzbekistan'])).toBe('Uzbekistan');
    expect(primaryCountry(['Mongolia', 'Pakistan'])).toBe('Mongolia');
    expect(primaryCountry(['Regional'])).toBeNull();
    expect(primaryCountry(['Russia'], null)).toBe('Russian Federation');
  });
});

describe('predicates', () => {
  it('recognises the opportunity types and the award type', () => {
    expect(isOpportunity('Request for Expression of Interest')).toBe(true);
    expect(isOpportunity('Invitation for Bids')).toBe(true);
    expect(isOpportunity('Invitation for Prequalification')).toBe(true);
    expect(isOpportunity('Contract Award')).toBe(false);
    expect(isOpportunity('General Procurement Notice')).toBe(false);
    expect(isOpportunity(null)).toBe(false);
    expect(isAward('Contract Award')).toBe(true);
  });

  it('treats the deadline instant itself as still open, and an unknown one as unknown', () => {
    expect(isOpen(NOW, NOW)).toBe(true);
    expect(isOpen(inDays(-0.001), NOW)).toBe(false);
    expect(isOpen(null, NOW)).toBeNull();
  });

  it('floors the day count like a duration', () => {
    expect(daysUntilDeadline(inDays(1.5), NOW)).toBe(1);
    expect(daysUntilDeadline(inDays(0.5), NOW)).toBe(0);
    expect(daysUntilDeadline(inDays(-0.5), NOW)).toBe(-1);
    expect(daysUntilDeadline(null, NOW)).toBeNull();
  });
});

describe('the stage-1 focus feed', () => {
  // The legacy fixture: only OP1 matches every rule.
  const OP1: FocusFields = {
    noticeType: 'Request for Expression of Interest',
    countries: ['Uzbekistan'],
    deadlineAt: inDays(10),
    publishedOn: '2026-07-01',
  };
  const notices: Record<string, FocusFields> = {
    OP1,
    OP2: { noticeType: 'Invitation for Bids', countries: ['Kazakhstan'], deadlineAt: inDays(-1) },
    OP3: { noticeType: 'Contract Award', countries: ['Uzbekistan'], deadlineAt: inDays(10) },
    OP4: { noticeType: 'Invitation for Bids', countries: ['Kenya'], deadlineAt: inDays(10) },
    OP5: { noticeType: 'Invitation for Bids', countries: ['Armenia'], deadlineAt: null },
  };
  const ids = (predicate: (notice: FocusFields) => boolean): string[] =>
    Object.entries(notices)
      .filter(([, notice]) => predicate(notice))
      .map(([id]) => id);

  it('keeps only actionable regional opportunities', () => {
    expect(ids((notice) => isFocus(notice, NOW))).toEqual(['OP1']);
  });

  it('ignores the region when asked only for actionable notices', () => {
    expect(ids((notice) => isActionable(notice, NOW))).toEqual(['OP1', 'OP4']);
  });

  it('covers the whole region with the group filter', () => {
    expect(ids((notice) => anyInGroup(notice.countries ?? []))).toEqual([
      'OP1',
      'OP2',
      'OP3',
      'OP5',
    ]);
  });

  it('holds back a notice whose publication date is still ahead', () => {
    const early: FocusFields = { ...OP1, publishedOn: '2026-09-25' };
    expect(isBiddingOpen(OP1, NOW)).toBe(true);
    expect(isBiddingOpen(early, NOW)).toBe(false);
    expect(isBiddingOpen({ ...early, publishedOn: null }, NOW)).toBe(true);
  });

  it('assigns each notice its stage', () => {
    const stages = Object.fromEntries(
      Object.entries(notices).map(([id, notice]) => [id, tenderStage(notice, NOW)]),
    );
    expect(stages).toEqual({
      OP1: 'open',
      OP2: 'closed',
      OP3: 'awarded',
      OP4: 'open',
      OP5: 'information',
    });
    expect(
      tenderStage({ noticeType: 'General Procurement Notice', deadlineAt: inDays(3) }, NOW),
    ).toBe('information');
  });

  it('lists a prequalification invitation as open until its deadline, like any invitation', () => {
    const type = 'Invitation for Prequalification';
    expect(tenderStage({ noticeType: type, deadlineAt: inDays(14) }, NOW)).toBe('open');
    expect(tenderStage({ noticeType: type, deadlineAt: inDays(-1) }, NOW)).toBe('closed');
    expect(tenderStage({ noticeType: type, deadlineAt: null }, NOW)).toBe('information');
  });

  it('closes an opportunity its issuer closed or cancelled, whatever its deadline', () => {
    // EBRD-47452136: "closed for response" in ECEPP on 2026-11-29 with a 7 Dec deadline.
    const closed = {
      noticeType: 'Invitation for Bids',
      deadlineAt: inDays(8),
      noticeStatus: 'Closed',
    };
    expect(tenderStage(closed, NOW)).toBe('closed');
    expect(isActionable(closed, NOW)).toBe(false);
    expect(isFocus({ ...closed, countries: ['Uzbekistan'] }, NOW)).toBe(false);
    expect(tenderStage({ ...closed, noticeStatus: ' cancelled ' }, NOW)).toBe('closed');
    expect(tenderStage({ ...closed, deadlineAt: null }, NOW)).toBe('closed');
    // Every other status keeps the deadline rule; a closed award stays an award.
    for (const status of ['Active', 'Open', 'Published', 'Information Only', null, undefined]) {
      expect(tenderStage({ ...closed, noticeStatus: status }, NOW)).toBe('open');
    }
    expect(tenderStage({ ...closed, noticeType: 'Contract Award' }, NOW)).toBe('awarded');
    expect(isClosedByIssuer('CLOSED')).toBe(true);
    expect(isClosedByIssuer('Closed for clarification')).toBe(false);
  });

  it("opens the other funders' calls until their deadline, but not an announced one", () => {
    // UNGM-324486, an ITB for streets in Kandahar open until 13 Dec 2026, counted as information until 2026-12-04.
    const itb = {
      noticeType: 'Invitation to bid',
      deadlineAt: inDays(9),
      noticeStatus: 'Open',
      countries: ['Afghanistan'],
    };
    expect(tenderStage(itb, NOW)).toBe('open');
    expect(isFocus(itb, NOW)).toBe(true);
    for (const type of [
      'Request for quotation',
      'Contract notice',
      'AMI',
      'Notice of funding opportunity',
    ]) {
      expect(tenderStage({ ...itb, noticeType: type }, NOW)).toBe('open');
    }
    expect(tenderStage({ ...itb, deadlineAt: inDays(-1) }, NOW)).toBe('closed');
    // The EC portal's forecast: announced, not open yet, whatever its deadline.
    const forecast = {
      noticeType: 'Call for proposals',
      deadlineAt: inDays(60),
      noticeStatus: 'Forecast',
    };
    expect(tenderStage(forecast, NOW)).toBe('information');
    expect(isActionable(forecast, NOW)).toBe(false);
    expect(tenderStage({ ...forecast, noticeStatus: 'Open' }, NOW)).toBe('open');
    expect(isOpportunity('Call for proposals')).toBe(true);
    expect(isOpportunity('Call for proposals', ' FORECAST ')).toBe(false);
    // IsDB's type is the procurement method, which its awards and general notices carry too.
    expect(tenderStage({ ...itb, noticeType: 'International Competitive Bidding' }, NOW)).toBe(
      'information',
    );
    expect(isOpportunity('Not set')).toBe(false);
  });
});
