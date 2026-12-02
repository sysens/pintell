import type { CompanyAggregate } from '../companies.repository.js';
import type { CompanyAwardRecord } from '../company-detail.repository.js';

export function aggregate(overrides: Partial<CompanyAggregate> = {}): CompanyAggregate {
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

export function awardRecord(overrides: Partial<CompanyAwardRecord> = {}): CompanyAwardRecord {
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
