import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { COMPANY_ORDERS, companyListWhere } from './companies.repository.js';
import { toCompanyAward, toCompanyRow } from './company.mapper.js';
import { aggregate, awardRecord } from './testing/fixtures.js';

const dialect = new PgDialect({ casing: 'snake_case' });

describe('company roster', () => {
  it('counts awarded bids only, and a punctuation-only search matches nothing', () => {
    const where = dialect.sqlToQuery(
      companyListWhere({ nameKey: 'pearl', category: 'construction' }),
    );
    expect(where.sql).toContain('"award_bidders"."role" = $1');
    expect(where.params).toEqual(['awarded', '%pearl%', '%pearl%', 'construction']);
    expect(dialect.sqlToQuery(companyListWhere({ nameKey: '' })).sql).toContain('false');
  });

  it('finds a firm by any of its spellings and counts it once', () => {
    const where = dialect.sqlToQuery(companyListWhere({ nameKey: 'aday grup' })).sql;
    // The firm's own key, or a spelling aliased to it.
    expect(where).toContain(
      'coalesce("company_aliases"."firm_key", "award_bidders"."name_key") like $2',
    );
    expect(where).toContain(
      'in (select member.firm_key from "company_aliases" member where member.name_key like $3)',
    );
    for (const order of Object.values(COMPANY_ORDERS)) {
      expect(dialect.sqlToQuery(order.at(-1) ?? sql``).sql).toBe(
        'coalesce("company_aliases"."firm_key", "award_bidders"."name_key")',
      );
    }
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
    expect(toCompanyAward(awardRecord(), ['pearl construction ltd']).jvPartners).toEqual([
      'Sigma Build LLC',
    ]);
    expect(toCompanyAward(awardRecord(), ['pearl construction ltd']).contractPrice).toEqual({
      amount: 900_000,
      currency: 'USD',
    });
    expect(
      toCompanyAward(awardRecord({ role: 'evaluated' }), ['pearl construction ltd']).contractPrice
        ?.amount,
    ).toBe(1_800_000);
  });

  it('does not list another spelling of the company as its partner', () => {
    const record = awardRecord({ jvMembers: ['PEARL CONSTRUCTION', 'Sigma Build LLC'] });
    expect(
      toCompanyAward(record, ['pearl construction ltd', 'pearl construction']).jvPartners,
    ).toEqual(['Sigma Build LLC']);
  });
});
