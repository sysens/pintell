import {
  OPPORTUNITY_NOTICE_TYPES,
  RADAR_RULES_VERSION,
  tenderFiltersSchema,
} from '@pintell/contracts';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import {
  startOfUtcDay,
  type TenderFilterInput,
  tenderFilterConditions,
  tenderFilterWhere,
  withoutFilters,
} from './tender-filters.js';
import { tenderOrderBy } from './tender-order.js';
import { stageCondition, stageExpression } from './tender-stage.js';

const dialect = new PgDialect({ casing: 'snake_case' });
const now = new Date('2026-09-24T08:00:00.000Z');

function render(filters: TenderFilterInput) {
  const where = tenderFilterWhere(filters, now);
  return where === undefined ? null : dialect.sqlToQuery(where);
}

function parse(query: Record<string, string | readonly string[]>): TenderFilterInput {
  return tenderFiltersSchema.parse(query);
}

function orderSql(parts: SQL[]): string[] {
  return parts.map((part) => dialect.sqlToQuery(part).sql);
}

describe('tenderFilterConditions', () => {
  it('adds nothing for an empty filter set', () => {
    expect(tenderFilterConditions(parse({}), now)).toEqual([]);
    expect(render({})).toBeNull();
  });

  it('matches a country case-insensitively on the primary column or by canonical spelling', () => {
    const query = render({
      country: ['uzbekistan', 'Kyrgyzstan'],
      canonicalCountries: ['uzbekistan', 'Kyrgyz Republic'],
    });
    expect(query?.sql).toContain('upper("notices"."country") in');
    expect(query?.params).toEqual(['UZBEKISTAN', 'KYRGYZSTAN', '{"uzbekistan","Kyrgyz Republic"}']);
  });

  it('falls back to the typed spelling for the array when no canonical list is given', () => {
    expect(render({ country: ['Uzbekistan'] })?.params).toEqual(['UZBEKISTAN', '{"Uzbekistan"}']);
  });

  it('matches regional notices by their region label, alone or beside countries', () => {
    const alone = render({ country: ['Regional'] });
    expect(alone?.sql).toBe('("notices"."region_label" is not null)');
    expect(alone?.params).toEqual([]);
    const beside = render({
      country: ['regional', 'Fiji'],
      canonicalCountries: ['regional', 'Fiji'],
    });
    expect(beside?.sql).toContain('"notices"."region_label" is not null');
    expect(beside?.sql).toContain('upper("notices"."country") in');
    expect(beside?.params).toEqual(['FIJI', '{"Fiji"}']);
    const both = render({ country: ['Regional', 'Fiji'], countryMatch: 'all' });
    expect(both?.sql).toMatch(/region_label" is not null\) and \(upper/);
  });

  it('matches nothing for an unknown country group, never the archive', () => {
    expect(render({ countryGroupMembers: null })?.sql).toBe('false');
    expect(render({ countryGroupMembers: [] })?.sql).toBe('false');
    const known = render({ countryGroupMembers: ['Uzbekistan', 'Tajikistan'] });
    expect(known?.sql).toContain('"notices"."countries" &&');
    expect(render({ countryGroupMembers: undefined })).toBeNull();
  });

  it('uses the literal opportunity predicate so the partial index applies', () => {
    const query = render(parse({ stage: 'open' }));
    const list = OPPORTUNITY_NOTICE_TYPES.map((type) => `'${type}'`).join(', ');
    expect(query?.sql).toContain(`"notices"."notice_type" in (${list})`);
    expect(query?.sql).toContain(`not in ('forecast')`);
    // Bound through the column encoder: an ISO string, never a Date (the
    // postgres-js driver cannot serialise a bare Date parameter).
    expect(query?.params).toEqual([now.toISOString()]);
  });

  it('bounds deadlines by whole UTC days on the resolved instant', () => {
    const query = render(parse({ deadlineFrom: '2026-10-01', deadlineTo: '2026-10-31' }));
    expect(query?.sql).toContain('"notices"."deadline_at" >=');
    expect(query?.sql).toContain('"notices"."deadline_at" <');
    expect(query?.params).toEqual([
      startOfUtcDay('2026-10-01', 0).toISOString(),
      '2026-11-01T00:00:00.000Z',
    ]);
  });

  it('bounds the published calendar date inclusively', () => {
    const query = render(parse({ publishedFrom: '2026-01-01', publishedTo: '2026-01-31' }));
    expect(query?.sql).toContain('"notices"."notice_date" >=');
    expect(query?.sql).toContain('"notices"."notice_date" <=');
    expect(query?.params).toEqual(['2026-01-01', '2026-01-31']);
  });

  it('means a readable public document by hasDocuments', () => {
    const query = render(parse({ hasDocuments: 'true' }));
    expect(query?.sql).toContain('"documents"."status" = \'fetched\'');
    expect(query?.sql).toContain('"documents"."owner_organization_id" is null');
    expect(render(parse({ hasDocuments: 'false' }))?.sql).toContain('not exists');
  });

  it('keeps tenders the radar flagged at least as seriously as asked, under the current rules', () => {
    const high = render(parse({ radar: 'high' }));
    expect(high?.sql).toContain('"notice_radars"."rules_version" =');
    expect(high?.sql).toContain('"notice_radars"."top_severity" in ($2)');
    expect(high?.params).toEqual([RADAR_RULES_VERSION, 'high']);
    expect(render(parse({ radar: 'medium' }))?.params).toEqual([
      RADAR_RULES_VERSION,
      'high',
      'medium',
    ]);
    expect(tenderFiltersSchema.safeParse({ radar: 'low' }).success).toBe(false);
  });

  it('combines list filters with AND and values with IN', () => {
    const query = render(
      parse({ category: ['consulting', 'it'], source: 'adb', q: 'road supervision' }),
    );
    expect(query?.sql).toContain("websearch_to_tsquery('english',");
    expect(query?.sql).toContain('"notices"."category" in');
    expect(query?.sql).toContain(' and ');
    expect(query?.params).toEqual(
      expect.arrayContaining(['consulting', 'it', 'adb', 'road supervision']),
    );
  });

  it('filters audience, notice type, method, subcategory and project exactly', () => {
    const query = render(
      parse({
        audience: 'firm',
        noticeType: 'Invitation for Bids',
        procurementMethod: ['QCBS', 'CQS'],
        subcategory: 'audit',
        projectId: 'P123456',
      }),
    );
    expect(query?.sql).toContain('"notices"."consulting_audience" =');
    expect(query?.sql).toContain('"notices"."procurement_method_code" in');
    expect(query?.params).toEqual(
      expect.arrayContaining(['firm', 'Invitation for Bids', 'QCBS', 'CQS', 'audit', 'P123456']),
    );
  });
});

describe('the legacy filters', () => {
  const region = ['Uzbekistan', 'Tajikistan'];

  it('reads the focus feed as an open opportunity in the region', () => {
    const query = render({ ...parse({ focus: 'true' }), focusCountries: region });
    expect(query?.sql).toContain('"notices"."deadline_at" >=');
    expect(query?.sql).toContain('"notices"."countries" &&');
    expect(query?.sql).not.toContain('not coalesce');
    expect(query?.params).toEqual([now.toISOString(), '{"Uzbekistan","Tajikistan"}']);
  });

  it('keeps undated and untyped notices on the archive side of the switch', () => {
    const query = render({ focus: false, focusCountries: region });
    expect(query?.sql).toMatch(/^not coalesce\(\(.*\), false\)$/u);
  });

  it('matches nothing in focus for an unknown region, and any region when none is given', () => {
    expect(render({ focus: true, focusCountries: null })?.sql).toContain('and false)');
    expect(render({ focus: true })?.sql).toContain('and true)');
  });

  it('lists exactly the given notices', () => {
    const query = render(parse({ noticeId: ['OP1', 'OP2'] }));
    expect(query?.sql).toBe('"notices"."id" in ($1, $2)');
    expect(query?.params).toEqual(['OP1', 'OP2']);
  });

  it('matches a country part and a notice status case-insensitively', () => {
    const query = render(parse({ countryContains: 'kyrgyz_%', noticeStatus: 'Published' }));
    expect(query?.sql).toContain('"notices"."country" ilike $1');
    expect(query?.sql).toContain('lower("notices"."notice_status") = lower($2)');
    expect(query?.params).toEqual(['%kyrgyz\\_\\%%', 'Published']);
  });

  it('reads hasDeadline off the published date', () => {
    expect(render(parse({ hasDeadline: 'true' }))?.sql).toBe(
      '"notices"."deadline_date" is not null',
    );
    expect(render(parse({ hasDeadline: 'false' }))?.sql).toBe('"notices"."deadline_date" is null');
  });
});

describe('stageCondition', () => {
  it('treats an untyped notice as information and an award as awarded', () => {
    expect(dialect.sqlToQuery(stageCondition('information', now)).sql).toContain('is null');
    expect(dialect.sqlToQuery(stageCondition('awarded', now)).params).toEqual(['Contract Award']);
  });

  it('binds `now` as an ISO string in conditions and in the stage expression', () => {
    for (const query of [
      dialect.sqlToQuery(stageCondition('open', now)),
      dialect.sqlToQuery(stageCondition('closed', now)),
      dialect.sqlToQuery(stageExpression(now)),
    ]) {
      expect(query.params).toContain(now.toISOString());
      expect(query.params.some((param) => param instanceof Date)).toBe(false);
    }
  });

  it('ORs several stages together', () => {
    const query = render(parse({ stage: ['open', 'awarded'] }));
    expect(query?.sql).toContain(' or ');
  });

  it('labels every row with one stage for facet grouping', () => {
    const query = dialect.sqlToQuery(stageExpression(now));
    expect(query.sql).toContain("then 'awarded'");
    expect(query.sql).toContain("else 'information' end");
  });

  it('puts an issuer-closed opportunity in the closed stage, never the open one', () => {
    const closedByIssuer = `(lower(btrim(coalesce("notices"."notice_status", ''))) in ('closed', 'cancelled'))`;
    expect(dialect.sqlToQuery(stageCondition('open', now)).sql).toContain(`not ${closedByIssuer}`);
    expect(dialect.sqlToQuery(stageCondition('closed', now)).sql).toContain(`or ${closedByIssuer}`);
    expect(dialect.sqlToQuery(stageCondition('information', now)).sql).toContain(
      `is null and not ${closedByIssuer}`,
    );
    // The issuer's closure is decided before the deadline in the stage expression.
    const expression = dialect.sqlToQuery(stageExpression(now)).sql;
    expect(expression.indexOf(closedByIssuer)).toBeLessThan(expression.indexOf("then 'open'"));
  });
});

describe('withoutFilters', () => {
  it('drops only the named filters', () => {
    const filters: TenderFilterInput = { country: ['Uzbekistan'], category: ['it'], q: 'x' };
    expect(withoutFilters(filters, ['country', 'canonicalCountries'])).toEqual({
      category: ['it'],
      q: 'x',
    });
  });
});

describe('tenderOrderBy', () => {
  it('ranks by relevance only when there is a query', () => {
    expect(orderSql(tenderOrderBy(undefined, 'audit'))[0]).toContain('ts_rank_cd');
    expect(orderSql(tenderOrderBy('relevance', undefined))).toEqual([
      '"notices"."notice_date" desc nulls last',
      '"notices"."id" desc',
    ]);
    expect(orderSql(tenderOrderBy(undefined, undefined))[0]).toBe(
      '"notices"."notice_date" desc nulls last',
    );
  });

  it('orders deadlines soonest first and value by project financing', () => {
    expect(orderSql(tenderOrderBy('deadline', 'x'))[0]).toBe(
      '"notices"."deadline_at" asc nulls last',
    );
    expect(orderSql(tenderOrderBy('value', undefined))[0]).toBe(
      '"projects"."total_amount_usd" desc nulls last',
    );
  });
});
