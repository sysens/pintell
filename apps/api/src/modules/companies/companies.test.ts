import { Test } from '@nestjs/testing';
import { companyDetailSchema, partnersResponseSchema } from '@pintell/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { NoticeCatalogRepository, type NoticeRef } from '../catalog/notice-catalog.repository.js';
import { passthroughCache } from '../catalog/testing/fixtures.js';
import { CompaniesRepository } from './companies.repository.js';
import { CompaniesService } from './companies.service.js';
import { CompanyDetailRepository } from './company-detail.repository.js';
import { type EvidenceRecord, partnerScore, PartnersRepository } from './partners.repository.js';
import { partnerScope, PartnersService } from './partners.service.js';
import { aggregate, awardRecord } from './testing/fixtures.js';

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

/** Pearl Construction is printed two ways; the shorter one is an alias of the firm. */
const PEARL_KEYS = ['pearl construction ltd', 'pearl construction'];

async function services(options: { breakdown?: boolean; wins?: boolean } = {}) {
  const evidence: EvidenceRecord[] = [
    {
      ...awardRecord({ jvMembers: ['Pearl Construction', 'Sigma Build LLC'] }),
      nameKey: 'pearl construction ltd',
    },
  ];
  const asked: { byKeys: (readonly string[])[]; awards: (readonly string[])[] } = {
    byKeys: [],
    awards: [],
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      CompaniesService,
      PartnersService,
      {
        provide: CompaniesRepository,
        useValue: {
          byKeys: (keys: readonly string[]) => {
            asked.byKeys.push(keys);
            return Promise.resolve(
              options.wins === false ? [] : keys.map((nameKey) => aggregate({ nameKey })),
            );
          },
          websites: () => Promise.resolve([]),
          keysOfFirms: (keys: readonly string[]) =>
            Promise.resolve(
              new Map(keys.map((key) => [key, key === PEARL_KEYS[0] ? PEARL_KEYS : [key]])),
            ),
        },
      },
      {
        provide: CompanyDetailRepository,
        useValue: {
          firm: (nameKey: string) =>
            Promise.resolve(
              PEARL_KEYS.includes(nameKey)
                ? { firmKey: PEARL_KEYS[0], keys: PEARL_KEYS }
                : { firmKey: nameKey, keys: [nameKey] },
            ),
          breakdown: () =>
            Promise.resolve(
              options.breakdown === false
                ? []
                : [
                    { dimension: 'category', value: 'construction', count: 2 },
                    { dimension: 'role', value: 'evaluated', count: 1 },
                  ],
            ),
          awards: (keys: readonly string[]) => {
            asked.awards.push(keys);
            return Promise.resolve([awardRecord({ role: 'evaluated' })]);
          },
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
  return {
    companies: moduleRef.get(CompaniesService),
    partners: moduleRef.get(PartnersService),
    asked,
  };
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

  it('opens the firm’s page from any of its spellings, over every spelling’s awards', async () => {
    const { companies, asked } = await services();
    const detail = await companies.detail('pearl-construction', { page: 1, pageSize: 20 });
    expect(asked.byKeys).toEqual([['pearl construction ltd']]);
    expect(asked.awards).toEqual([PEARL_KEYS]);
    expect(detail.company.slug).toBe('pearl-construction-ltd');
  });

  it('answers 404 for a name no award carries', async () => {
    const { companies } = await services({ breakdown: false });
    await expect(companies.detail('nobody', { page: 1, pageSize: 20 })).rejects.toMatchObject({
      status: 404,
    });
  });
});
