import { Test } from '@nestjs/testing';
import { companyDetailSchema, partnersResponseSchema } from '@pintell/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { NoticeCatalogRepository, type NoticeRef } from '../catalog/notice-catalog.repository.js';
import { passthroughCache } from '../catalog/testing/fixtures.js';
import {
  COMPANY_ORDERS,
  CompaniesRepository,
  type CompanyAggregate,
  companyListWhere,
} from './companies.repository.js';
import { CompaniesService } from './companies.service.js';
import { toCompanyAward, toCompanyRow } from './company.mapper.js';
import { type CompanyAwardRecord, CompanyDetailRepository } from './company-detail.repository.js';
import { type EvidenceRecord, partnerScore, PartnersRepository } from './partners.repository.js';
import { partnerScope, PartnersService } from './partners.service.js';

const dialect = new PgDialect({ casing: 'snake_case' });

function notice(overrides: Partial<NoticeRef> = {}): NoticeRef {
  return {
    id: 'OP1',
    source: 'worldbank',
    noticeType: 'Invitation for Bids',
    title: 'Pumping station',
    projectId: 'P123456',
    projectName: null,
    category: 'construction',
    subcategory: null,
    country: 'Kyrgyzstan',
    countries: ['Kyrgyzstan'],
    noticeDate: '2026-09-01',
    ...overrides,
  };
}

function aggregate(overrides: Partial<CompanyAggregate> = {}): CompanyAggregate {
  return {
    nameKey: 'pearl construction ltd',
    name: 'Pearl Construction Ltd.',
    country: 'Uzbekistan',
    wins: 3,
    totalUsd: '2500000.00',
    usdAwards: 2,
    firstAwardDate: '2019-05-01',
    latestAwardDate: '2026-03-01',
    ...overrides,
  };
}

function awardRecord(overrides: Partial<CompanyAwardRecord> = {}): CompanyAwardRecord {
  return {
    noticeId: 'OP_W1',
    role: 'awarded',
    jvMembers: ['Pearl Construction Ltd.', 'Sigma Build LLC'],
    price: '900000',
    currency: 'USD',
    awardDate: '2026-03-01',
    contractPrice: '1800000',
    awardCurrency: 'USD',
    source: 'worldbank',
    title: 'Water intake',
    projectName: null,
    country: 'Kyrgyz Republic',
    countries: ['Kyrgyz Republic'],
    category: 'construction',
    subcategory: null,
    contactWebUrl: null,
    ...overrides,
  };
}

describe('partner scope', () => {
  it('matches the line of work in the tender’s country and its focus group', () => {
    const scope = partnerScope(notice());
    expect(scope?.countries).toEqual(['Kyrgyz Republic']);
    expect(scope?.region).toEqual(
      expect.arrayContaining(['Kyrgyz Republic', 'Uzbekistan', 'Armenia']),
    );
    expect(scope?.subcategory).toBeNull();
  });

  it('suggests nobody without a line of work to match on', () => {
    expect(partnerScope(notice({ category: 'unknown' }))).toBeNull();
    expect(partnerScope(notice({ category: 'consulting', subcategory: null }))).toBeNull();
    expect(partnerScope(notice({ category: 'consulting', subcategory: 'other' }))).toBeNull();
    expect(partnerScope(notice({ country: null, countries: [] }))).toBeNull();
    expect(
      partnerScope(notice({ category: 'consulting', subcategory: 'audit' }))?.subcategory,
    ).toBe('audit');
  });

  it('scores recent same-country wins highest, with stated constants', () => {
    const scope = partnerScope(notice());
    if (scope === null) {
      throw new Error('expected a scope');
    }
    const score = dialect.sqlToQuery(partnerScore(scope, '2026-09-24'));
    expect(score.sql).toContain('then 2 else 1 end');
    expect(score.sql).toContain('power(0.5');
    expect(score.sql).toContain('/ 1096');
    expect(score.params).toContain('2026-09-24');
  });
});

describe('company roster', () => {
  it('counts awarded bids only, and a punctuation-only search matches nothing', () => {
    const where = dialect.sqlToQuery(
      companyListWhere({ nameKey: 'pearl', category: 'construction' }),
    );
    expect(where.sql).toContain('"award_bidders"."role" = $1');
    expect(where.params).toEqual(['awarded', '%pearl%', 'construction']);
    expect(dialect.sqlToQuery(companyListWhere({ nameKey: '' })).sql).toContain('false');
  });

  it('offers exactly the whitelisted orders', () => {
    expect(Object.keys(COMPANY_ORDERS).sort()).toEqual(['latest', 'name', 'value', 'wins']);
  });

  it('builds rows only for names the contract can carry', () => {
    expect(toCompanyRow(aggregate(), undefined)).toMatchObject({
      slug: 'pearl-construction-ltd',
      totalUsd: 2_500_000,
      website: null,
    });
    expect(toCompanyRow(aggregate({ name: '!!!' }), undefined)).toBeNull();
  });

  it('lists joint-venture partners without the company itself', () => {
    expect(toCompanyAward(awardRecord(), 'pearl construction ltd').jvPartners).toEqual([
      'Sigma Build LLC',
    ]);
    expect(toCompanyAward(awardRecord(), 'pearl construction ltd').contractPrice).toEqual({
      amount: 900_000,
      currency: 'USD',
    });
    expect(
      toCompanyAward(awardRecord({ role: 'evaluated' }), 'pearl construction ltd').contractPrice
        ?.amount,
    ).toBe(1_800_000);
  });
});

async function services(options: { breakdown?: boolean; wins?: boolean } = {}) {
  const evidence: EvidenceRecord[] = [{ ...awardRecord(), nameKey: 'pearl construction ltd' }];
  const moduleRef = await Test.createTestingModule({
    providers: [
      CompaniesService,
      PartnersService,
      {
        provide: CompaniesRepository,
        useValue: {
          byKeys: (keys: readonly string[]) =>
            Promise.resolve(
              options.wins === false ? [] : keys.map((nameKey) => aggregate({ nameKey })),
            ),
          websites: () => Promise.resolve([]),
        },
      },
      {
        provide: CompanyDetailRepository,
        useValue: {
          breakdown: () =>
            Promise.resolve(
              options.breakdown === false
                ? []
                : [
                    { dimension: 'category', value: 'construction', count: 2 },
                    { dimension: 'role', value: 'evaluated', count: 1 },
                  ],
            ),
          awards: () => Promise.resolve([awardRecord({ role: 'evaluated' })]),
          awardsCount: () => Promise.resolve(1),
          appearance: () => Promise.resolve({ name: 'Pearl Construction Ltd.', country: null }),
        },
      },
      {
        provide: PartnersRepository,
        useValue: {
          candidates: () =>
            Promise.resolve([
              {
                nameKey: 'pearl construction ltd',
                sameCategoryWins: 3,
                sameCountryWins: 1,
                score: 2.4,
              },
              { nameKey: 'no evidence llc', sameCategoryWins: 1, sameCountryWins: 0, score: 0.3 },
            ]),
          evidence: () => Promise.resolve(evidence),
        },
      },
      {
        provide: NoticeCatalogRepository,
        useValue: {
          findRef: (id: string) =>
            Promise.resolve(
              id === 'OP1'
                ? notice()
                : id === 'OP_UNKNOWN'
                  ? notice({ category: 'unknown' })
                  : null,
            ),
        },
      },
      { provide: CacheService, useValue: passthroughCache },
    ],
  }).compile();
  return { companies: moduleRef.get(CompaniesService), partners: moduleRef.get(PartnersService) };
}

describe('PartnersService', () => {
  it('returns ranked suggestions, each with the awards it rests on', async () => {
    const { partners } = await services();
    const result = await partners.suggest('OP1', 10);
    expect(partnersResponseSchema.parse(result)).toEqual(result);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      company: { slug: 'pearl-construction-ltd' },
      sameCategoryWins: 3,
      sameCountryWins: 1,
      evidence: [{ noticeId: 'OP_W1', jvPartners: ['Sigma Build LLC'] }],
    });
  });

  it('answers an empty list for an unclassified tender and 404 for an unknown one', async () => {
    const { partners } = await services();
    expect(await partners.suggest('OP_UNKNOWN', 10)).toEqual({ items: [] });
    await expect(partners.suggest('OP404', 10)).rejects.toMatchObject({ status: 404 });
  });
});

describe('CompaniesService.detail', () => {
  it('shows a company that only ever lost, with no wins', async () => {
    const { companies } = await services({ wins: false });
    const detail = await companies.detail('pearl-construction-ltd', { page: 1, pageSize: 20 });
    expect(companyDetailSchema.parse(detail)).toEqual(detail);
    expect(detail.company).toMatchObject({ wins: 0, name: 'Pearl Construction Ltd.' });
    expect(detail.byRole).toEqual([{ value: 'evaluated', count: 1, label: null }]);
  });

  it('answers 404 for a name no award carries', async () => {
    const { companies } = await services({ breakdown: false });
    await expect(companies.detail('nobody', { page: 1, pageSize: 20 })).rejects.toMatchObject({
      status: 404,
    });
  });
});
