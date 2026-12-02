import {
  AWARD_PARSER_VERSION,
  type AwardBid,
  type AwardCompany,
  type AwardDetails,
} from '@pintell/domain/tenders';
import { describe, expect, it } from 'vitest';

import { FixedClock, RecordingCacheTags, testContext } from '../../testing/fakes.js';
import { awardRows, type AwardRows } from './award-rows.js';
import { type AwardNotice, AwardStore } from './award-store.js';
import { ParseAwardsHandler, reparseBelow } from './parse-awards.handler.js';

const now = new Date('2026-09-24T08:00:00.000Z');
/** Fixtures from before prices were read part by part: amounts with no printed code. */
const NO_PARTS = { bidPriceOpening: [], evaluatedPrice: [], contractPrice: [] };

function company(name: string, overrides: Partial<AwardCompany> = {}): AwardCompany {
  return {
    name,
    reference: null,
    address: null,
    country: 'Uzbekistan',
    anonymous: false,
    ...overrides,
  };
}

function bid(members: AwardCompany[], overrides: Partial<AwardBid> = {}): AwardBid {
  return {
    members,
    currency: 'USD',
    bidPriceOpening: '120000.00',
    evaluatedPrice: '118000.00',
    contractPrice: '115000.00',
    priceParts: NO_PARTS,
    rejectionReason: null,
    ...overrides,
  };
}

function details(overrides: Partial<AwardDetails> = {}): AwardDetails {
  const lead = company('Pearl Construction Ltd.');
  return {
    parserVersion: AWARD_PARSER_VERSION,
    template: 'contract_award',
    awardDate: '2026-08-30',
    contractDuration: '12 Month(s)',
    currency: 'USD',
    bidPriceOpening: '120000.00',
    evaluatedPrice: '118000.00',
    contractPrice: '115000.00',
    priceParts: NO_PARTS,
    winner: lead,
    winnerAnonymous: false,
    awarded: [bid([lead, company('Delta Engineering LLC')])],
    evaluated: [bid([company('Orion Group')], { contractPrice: null })],
    rejected: [
      bid([company('Nova LLC')], {
        rejectionReason: 'not responsive',
        evaluatedPrice: null,
        contractPrice: null,
      }),
    ],
    ...overrides,
  };
}

describe('awardRows', () => {
  it('flattens the winner into the award row and keeps the three bidder lists apart', () => {
    const rows = awardRows(details(), '2026-09-01', now);
    expect(rows.award).toMatchObject({
      awardDate: '2026-08-30',
      contractPrice: '115000.00',
      supplierName: 'Pearl Construction Ltd.',
      supplierNameKey: 'pearl construction ltd',
      isAnonymous: false,
      parserVersion: AWARD_PARSER_VERSION,
    });
    expect(rows.bidders.map((row) => [row.role, row.position, row.name, row.price])).toEqual([
      ['awarded', 0, 'Pearl Construction Ltd.', '115000.00'],
      ['evaluated', 0, 'Orion Group', '118000.00'],
      ['rejected', 0, 'Nova LLC', '120000.00'],
    ]);
    expect(rows.bidders[0]?.jvMembers).toEqual([
      'Pearl Construction Ltd.',
      'Delta Engineering LLC',
    ]);
    expect(rows.bidders[2]?.rejectionReason).toBe('not responsive');
  });

  it('flags an anonymous individual winner and never stores the placeholder as a company', () => {
    const anonymous = company('Individual Consultant', { anonymous: true });
    const rows = awardRows(
      details({
        winner: null,
        winnerAnonymous: true,
        awarded: [bid([anonymous])],
        evaluated: [],
        rejected: [],
      }),
      null,
      now,
    );
    expect(rows.award).toMatchObject({
      isAnonymous: true,
      supplierName: null,
      supplierNameKey: null,
    });
    expect(rows.bidders).toEqual([]);
    expect(rows.anonymousBids).toBe(1);
  });

  it('keeps a parse without details as a row, falling back to the notice date', () => {
    const empty = details({
      winner: null,
      awardDate: null,
      contractPrice: null,
      evaluatedPrice: null,
      bidPriceOpening: null,
      awarded: [],
      evaluated: [],
      rejected: [],
    });
    const rows = awardRows(empty, '2026-09-01', now);
    expect(rows.award).toMatchObject({
      awardDate: '2026-09-01',
      supplierName: null,
      parserVersion: AWARD_PARSER_VERSION,
    });
    expect(rows.bidders).toEqual([]);
  });

  it('refuses an amount that cannot be money', () => {
    const rows = awardRows(details({ contractPrice: '123456789012345678.00' }), null, now);
    expect(rows.award.contractPrice).toBeNull();
  });
});

class MemoryAwards extends AwardStore {
  readonly asked: number[] = [];
  readonly saved: { noticeId: string; rows: AwardRows }[] = [];
  readonly stamped: string[][] = [];

  constructor(private readonly notices: AwardNotice[]) {
    super();
  }

  pending(_limit: number, belowVersion: number): Promise<AwardNotice[]> {
    this.asked.push(belowVersion);
    return Promise.resolve(this.notices);
  }

  save(noticeId: string, rows: AwardRows): Promise<void> {
    this.saved.push({ noticeId, rows });
    return Promise.resolve();
  }

  stampAwardFlags(noticeIds: readonly string[]): Promise<number> {
    this.stamped.push([...noticeIds]);
    return Promise.resolve(noticeIds.length);
  }
}

describe('award re-parse selection', () => {
  it('re-parses below the current parser version, never above it', () => {
    expect(reparseBelow(undefined)).toBe(AWARD_PARSER_VERSION);
    expect(reparseBelow(2)).toBe(2);
    expect(reparseBelow(AWARD_PARSER_VERSION + 5)).toBe(AWARD_PARSER_VERSION);
  });

  it('stores every pending parse, useful or not, so the sweep advances', async () => {
    const store = new MemoryAwards([
      { id: 'OP-A', noticeDate: '2026-09-01', body: '<p>Nothing an award parser can read.</p>' },
    ]);
    const cache = new RecordingCacheTags();
    const handler = new ParseAwardsHandler(store, cache, new FixedClock(now));
    const result = await handler.handle({ limit: 200, reparseOlderThanVersion: 3 }, testContext());
    expect(store.asked).toEqual([3]);
    expect(store.saved.map((entry) => entry.noticeId)).toEqual(['OP-A']);
    expect(result).toMatchObject({ parsed: 1, useful: 0, withoutDetails: 1 });
    expect(cache.bumped).toEqual(['tenders']);
    expect(store.stamped).toEqual([['OP-A']]);
  });
});
