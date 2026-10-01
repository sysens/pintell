import { tenderFiltersSchema } from '@pintell/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { budgetUsd, statusCondition } from './tender-attribute-filter.js';
import { type TenderFilterInput, tenderFilterWhere } from './tender-filters.js';
import { stageCondition } from './tender-stage.js';

const dialect = new PgDialect({ casing: 'snake_case' });
const now = new Date('2026-09-24T08:00:00.000Z');

function render(filters: TenderFilterInput) {
  const where = tenderFilterWhere(filters, now);
  return where === undefined ? null : dialect.sqlToQuery(where);
}

function parse(query: Record<string, string | readonly string[]>): TenderFilterInput {
  return tenderFiltersSchema.parse(query);
}

describe('match modes', () => {
  const countries = {
    country: ['Kyrgyzstan', 'Tajikistan'],
    canonicalCountries: ['Kyrgyz Republic', 'Tajikistan'],
  };

  it('wants every selected country with countryMatch=all, each on either column', () => {
    const query = render({ ...countries, countryMatch: 'all' });
    expect(query?.sql).toBe(
      '((upper("notices"."country") in ($1) or "notices"."countries" && $2) and (upper("notices"."country") in ($3) or "notices"."countries" && $4))',
    );
    expect(query?.params).toEqual([
      'KYRGYZSTAN',
      '{"Kyrgyz Republic"}',
      'TAJIKISTAN',
      '{"Tajikistan"}',
    ]);
  });

  it('matches one selected country the same way under either mode', () => {
    const one = { country: ['Kyrgyzstan'], canonicalCountries: ['Kyrgyz Republic'] };
    expect(render({ ...one, countryMatch: 'all' })).toEqual(render(one));
    expect(render({ ...countries, countryMatch: 'any' })).toEqual(render(countries));
  });

  it('wants every selected sector with sectorMatch=all', () => {
    const sector = parse({ sector: ['health', 'energy'] });
    expect(render({ ...sector, sectorMatch: 'all' })?.sql).toBe('"notices"."sectors" @> $1');
    expect(render(sector)?.sql).toBe('"notices"."sectors" && $1');
    // Without a sector the mode alone filters nothing.
    expect(render({ sectorMatch: 'all', countryMatch: 'all' })).toBeNull();
  });
});

describe('status', () => {
  it('reads the early statuses off the opportunity kind and the rest off the stage', () => {
    const kind = (status: 'pipeline' | 'forecast') =>
      dialect.sqlToQuery(statusCondition(status, now));
    expect(kind('pipeline')).toMatchObject({
      sql: '"notices"."opportunity_kind" = $1',
      params: ['potential'],
    });
    expect(kind('forecast').params).toEqual(['upcoming']);
    for (const stage of ['open', 'closed', 'awarded'] as const) {
      expect(dialect.sqlToQuery(statusCondition(stage, now))).toEqual(
        dialect.sqlToQuery(stageCondition(stage, now)),
      );
    }
  });

  it('ORs the selected statuses and binds `now` as an ISO string', () => {
    const query = render(parse({ status: ['pipeline', 'open'] }));
    expect(query?.sql).toMatch(/^\("notices"\."opportunity_kind" = \$1 or \(.*\)\)$/u);
    expect(query?.params).toEqual(['potential', now.toISOString()]);
  });
});

describe('eligibility, language and authority', () => {
  it('reserves individual notices and leaves everything else to organisations', () => {
    expect(render({ eligibility: 'individual' })).toMatchObject({
      sql: '"notices"."consulting_audience" = $1',
      params: ['individual'],
    });
    expect(render({ eligibility: 'organisation' })?.sql).toBe(
      '"notices"."consulting_audience" is distinct from \'individual\'',
    );
  });

  it('matches languages and authorities whole, trimmed and case-insensitively', () => {
    const query = render({
      language: [' English', 'english', 'Spanish; Castilian'],
      authority: ['  Ministry of Health '],
    });
    expect(query?.sql).toBe(
      '(lower("notices"."notice_language") in ($1, $2) and lower(btrim("notices"."contact_organization")) in ($3))',
    );
    expect(query?.params).toEqual(['english', 'spanish; castilian', 'ministry of health']);
    expect(render({ language: [], authority: [] })).toBeNull();
  });
});

describe('modifiedFrom', () => {
  it('bounds the content change time from the start of the UTC day', () => {
    expect(render(parse({ modifiedFrom: '2026-09-01' }))).toMatchObject({
      sql: '"notices"."content_changed_at" >= $1',
      params: ['2026-09-01T00:00:00.000Z'],
    });
  });
});

describe('budget', () => {
  it('converts a foreign budget at the latest rate and yields null without a budget or a rate', () => {
    const usd = dialect.sqlToQuery(budgetUsd()).sql;
    expect(usd).toContain('when "notices"."estimated_value" is null then null');
    expect(usd).toContain('when "notices"."currency" = \'USD\' then "notices"."estimated_value"');
    expect(usd).toContain(
      '"notices"."estimated_value" / (select "fx_rates"."units_per_usd" from "fx_rates" where "fx_rates"."currency" = "notices"."currency" order by "fx_rates"."rate_date" desc limit 1)',
    );
  });

  it('bounds the dollar budget with one closed range, a missing bound left open', () => {
    const both = render(parse({ budgetMin: '10000', budgetMax: '250000.5' }));
    expect(both?.sql).toMatch(/^numrange\(\$1, \$2, '\[\]'\) @> \(case /u);
    expect(both?.params).toEqual(['10000', '250000.5']);
    expect(render({ budgetMin: 10_000 })?.params).toEqual(['10000', null]);
    expect(render({ budgetMax: 5_000 })?.params).toEqual([null, '5000']);
    expect(render({})).toBeNull();
  });
});
