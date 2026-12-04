import { Test } from '@nestjs/testing';
import { awardFeedItemSchema, similarAwardsResponseSchema } from '@pintell/contracts';
import { SimilarAwards, type StoredNeighbour } from '@pintell/search';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { NoticeCatalogRepository } from '../catalog/notice-catalog.repository.js';
import { passthroughCache } from '../catalog/testing/fixtures.js';
import { groupByNotice, toAwardFeedItem } from './award.mapper.js';
import {
  type AwardRecord,
  awardFeedWhere,
  AwardsRepository,
  type BidderRecord,
  likePattern,
} from './awards.repository.js';
import { AwardsService, resolveAwardFilters } from './awards.service.js';

const dialect = new PgDialect({ casing: 'snake_case' });

function award(overrides: Partial<AwardRecord> = {}): AwardRecord {
  return {
    noticeId: 'OP00400001',
    source: 'worldbank',
    title: 'Rehabilitation of the Chirchik water intake',
    projectId: 'P123456',
    projectName: 'Water Supply Project',
    country: 'Uzbekistan',
    countries: ['Uzbekistan'],
    category: 'construction',
    subcategory: null,
    contactWebUrl: null,
    awardDate: '2026-03-01',
    contractDuration: '18 months',
    currency: 'USD',
    contractPrice: '1250000.00',
    evaluatedPrice: '1240000.00',
    supplierNameKey: 'pearl construction ltd',
    supplierWebsite: 'https://pearl.example',
    supplierWebsiteSource: 'search',
    ...overrides,
  };
}

function bidder(overrides: Partial<BidderRecord>): BidderRecord {
  return {
    noticeId: 'OP00400001',
    role: 'awarded',
    position: 0,
    name: 'Pearl Construction Ltd.',
    nameKey: 'pearl construction ltd',
    country: 'Uzbekistan',
    price: '1250000.00',
    currency: 'USD',
    rejectionReason: null,
    jvMembers: [],
    ...overrides,
  };
}

const bidders = [
  bidder({}),
  bidder({
    role: 'evaluated',
    name: 'Delta Build LLC',
    nameKey: 'delta build llc',
    price: '1300000',
  }),
  bidder({
    role: 'rejected',
    name: 'Omega JV',
    nameKey: 'omega jv',
    currency: 'Kyrgyzstan Som',
    rejectionReason: 'Bid security missing',
    jvMembers: ['Omega JV', 'Sigma Ltd'],
  }),
];

describe('award mapping', () => {
  it('keeps the three bidder groups apart and enriches only the winner', () => {
    const item = toAwardFeedItem(award(), bidders);
    expect(awardFeedItemSchema.parse(item)).toEqual(item);
    expect(item.bidders.awarded).toHaveLength(1);
    expect(item.bidders.awarded[0]).toMatchObject({
      companySlug: 'pearl-construction-ltd',
      website: 'https://pearl.example',
      bidPrice: { amount: 1_250_000, currency: 'USD' },
      evaluatedPrice: { amount: 1_240_000, currency: 'USD' },
    });
    expect(item.bidders.evaluated[0]).toMatchObject({ website: null, reason: null });
    expect(item.bidders.rejected[0]).toMatchObject({
      reason: 'Bid security missing',
      jvMembers: ['Omega JV', 'Sigma Ltd'],
      // A currency printed by name has no ISO code to send.
      bidPrice: null,
    });
  });

  it('groups bidder rows by award', () => {
    const grouped = groupByNotice([...bidders, bidder({ noticeId: 'OP2' })]);
    expect(grouped.get('OP00400001')).toHaveLength(3);
    expect(grouped.get('OP2')).toHaveLength(1);
  });
});

describe('awardFeedWhere', () => {
  const render = (query: Parameters<typeof resolveAwardFilters>[0]) =>
    dialect.sqlToQuery(awardFeedWhere(resolveAwardFilters(query)));

  it('lists only awards with a named winner', () => {
    expect(render({}).sql).toContain('"contract_awards"."supplier_name_key" is not null');
  });

  it('matches q against bidder name keys or the title, and against a role only when both are given', () => {
    const both = render({ q: 'Pearl Construction', role: 'rejected' });
    expect(both.sql).toContain('"award_bidders"."role" =');
    expect(both.sql).not.toContain('ilike');
    expect(both.params).toEqual(expect.arrayContaining(['%pearl construction%', 'rejected']));
    const text = render({ q: '100%_done' });
    expect(text.sql).toContain('ilike');
    expect(text.params).toContain('%100\\%\\_done%');
    expect(render({ role: 'evaluated' }).sql).toContain('exists (select 1 from "award_bidders"');
  });

  it('finds a bidder by any spelling of its firm', () => {
    const where = render({ q: 'aday group' });
    expect(where.sql).toContain(
      'from "award_bidders" left join "company_aliases" on "company_aliases"."name_key" = "award_bidders"."name_key"',
    );
    expect(where.sql).toContain(
      'coalesce("company_aliases"."firm_key", "award_bidders"."name_key") like',
    );
    expect(where.sql).toContain(
      'select member.firm_key from "company_aliases" member where member.name_key like',
    );
    // The firm's key, its spellings, and the title.
    expect(where.params.filter((param) => param === '%aday group%')).toHaveLength(3);
  });

  it('keeps one project’s awards for the radar report', () => {
    const where = render({ projectId: 'P162263' });
    expect(where.sql).toContain('"notices"."project_id" =');
    expect(where.params).toContain('P162263');
  });

  it('matches nothing for an unknown country group', () => {
    expect(render({ countryGroup: 'atlantis' }).sql).toContain('false');
  });

  it('escapes LIKE metacharacters in search text', () => {
    expect(likePattern('a%b_c\\d')).toBe('%a\\%b\\_c\\\\d%');
  });
});

describe('similar awards', () => {
  async function service(neighbours: StoredNeighbour[]) {
    const repository = {
      byNoticeIds: (ids: readonly string[]) =>
        Promise.resolve(
          ids.filter((id) => id !== 'OP_GONE').map((noticeId) => award({ noticeId })),
        ),
      biddersOf: (ids: readonly string[]) =>
        Promise.resolve(ids.map((noticeId) => bidder({ noticeId }))),
      passages: (ids: readonly string[]) =>
        Promise.resolve(
          ids.map((chunkId) => ({
            chunkId,
            documentId: null,
            charStart: 120,
            charEnd: 163,
            text:
              chunkId === 'chunk-stale'
                ? 'A sentence written by a later re-index.'
                : 'Supervision of intake rehabilitation works.',
          })),
        ),
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AwardsService,
        { provide: AwardsRepository, useValue: repository },
        {
          provide: NoticeCatalogRepository,
          useValue: { findRef: (id: string) => Promise.resolve(id === 'OP1' ? { id } : null) },
        },
        { provide: SimilarAwards, useValue: { read: () => Promise.resolve(neighbours) } },
        { provide: CacheService, useValue: passthroughCache },
      ],
    }).compile();
    return moduleRef.get(AwardsService);
  }

  const neighbour = (
    awardNoticeId: string,
    score: number,
    passage: string,
    chunkId: string | null = null,
  ): StoredNeighbour => ({
    awardNoticeId,
    score,
    passage,
    chunkId,
    computedAt: new Date('2026-09-01T00:00:00.000Z'),
    winnerKey: 'pearl construction ltd',
  });

  it('keeps the neighbours’ order and carries the matched passage with each score', async () => {
    const result = await (
      await service([
        neighbour('OP_B', 0.91, 'Supervision of intake rehabilitation works.'),
        neighbour('OP_GONE', 0.9, 'A re-parsed award without a winner.'),
        neighbour('OP_A', 1.2, '  '),
        neighbour('OP_C', 0.72, 'Construction of a pumping station.'),
      ])
    ).similar('OP1', 10);
    expect(similarAwardsResponseSchema.parse(result)).toEqual(result);
    expect(result.items.map((item) => [item.noticeId, item.matchScore])).toEqual([
      ['OP_B', 0.91],
      ['OP_C', 0.72],
    ]);
    expect(result.items[0]?.matchPassage).toBe('Supervision of intake rehabilitation works.');
  });

  it('cites the passage only while its chunk still holds exactly that sentence', async () => {
    const passage = 'Supervision of intake rehabilitation works.';
    const result = await (
      await service([
        neighbour('OP_B', 0.91, passage, 'chunk-live'),
        neighbour('OP_C', 0.8, passage, 'chunk-stale'),
        neighbour('OP_D', 0.7, passage),
      ])
    ).similar('OP1', 10);
    expect(result.items.map((item) => item.matchCitation)).toEqual([
      { kind: 'text', chunkId: 'chunk-live', documentId: null, start: 120, end: 163 },
      null,
      null,
    ]);
  });

  it('answers 404 for an unknown tender', async () => {
    await expect((await service([])).similar('OP404', 10)).rejects.toMatchObject({ status: 404 });
  });
});
