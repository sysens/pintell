import { expertDirectoryFacetQuerySchema, type ExpertFacet } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { STUB_DATABASE } from '../member/testing/stubs.js';
import { expertConditions } from './expert-filters.js';
import { countedFacetQuery, namedFacetQuery, nameableValues } from './facet-queries.js';
import { FacetsRepository } from './facets.repository.js';

// Rendered only: the stub database never connects.
const db = STUB_DATABASE.db;
const TERM = '88888888-8888-4888-8888-888888888888';
const OTHER = '99999999-9999-4999-8999-999999999999';
const OPTIONS = { locale: 'en', contains: undefined, limit: 30 } as const;

function conditions(query: Record<string, string | string[]>, facet: ExpertFacet) {
  return expertConditions(expertDirectoryFacetQuerySchema.parse(query), facet);
}

function counted(facet: ExpertFacet, query: Record<string, string | string[]> = {}) {
  return countedFacetQuery(db, facet, conditions(query, facet), OPTIONS).toSQL();
}

function named(
  facet: ExpertFacet,
  values: string[],
  query: Record<string, string | string[]> = {},
) {
  return namedFacetQuery(db, facet, conditions(query, facet), values, 'uz').toSQL();
}

describe('counted facet values', () => {
  it('counts each role once per matching expert, most held first, within the limit', () => {
    const { sql, params } = counted('role', { skill: TERM });
    expect(sql).toMatch(
      /^select "expert_types"\."slug", coalesce\(nullif\("expert_types"\."name_en", ''\), "expert_types"\."name_en"\), count\(distinct "expert_type_links"\."expert_id"\) from "expert_type_links" inner join "expert_types"/,
    );
    expect(sql).toContain('where "expert_type_links"."expert_id" in (select "id" from "experts"');
    expect(sql).toMatch(
      /order by count\(distinct "expert_type_links"\."expert_id"\) desc, .* asc limit \$\d+$/,
    );
    expect(params).toEqual([TERM, 30]);
  });

  it('leaves the facet own filter out and narrows its values by name', () => {
    const query = countedFacetQuery(db, 'skill', conditions({ skill: TERM }, 'skill'), {
      ...OPTIONS,
      contains: '50%',
    }).toSQL();
    expect(query.params).not.toContain(TERM);
    expect(query.sql).toContain('"terms"."name" ilike $');
    expect(query.params).toContain('%50\\%%');
  });

  it('counts a job on the profile and in the work history, once per expert', () => {
    const { sql } = counted('job');
    expect(sql).toContain(
      'from ((select "expert_id" as "expert_id", "term_id" as "value" from "expert_term_links"',
    );
    expect(sql).toContain(
      'union (select "expert_id" as "expert_id", "job_term_id" as "value" from "expert_experiences"',
    );
    expect(sql).toContain('count(distinct "expert_id")');
    expect(sql).toContain('"pairs" inner join "terms" on "terms"."id" = "value"');
  });

  it('files a role under its family, and a family under itself', () => {
    const { sql } = counted('family');
    expect(sql).toContain(
      'inner join "expert_types" "families" on "families"."slug" = coalesce("expert_types"."parent_slug", "expert_types"."slug")',
    );
  });

  it('counts categories on the matching experts themselves', () => {
    const { sql, params } = counted('category', { role: 'team-leader' });
    expect(sql).toMatch(/from "experts" inner join "expert_categories"/);
    expect(sql).toContain('exists (select 1 from "expert_type_links"');
    expect(params).toContain('team-leader');
  });
});

describe('named facet values (legacy id=)', () => {
  it('answers exactly the given roles by name, zero counts included, with no limit', () => {
    const { sql, params } = named('role', ['team-leader', 'engineer'], { skill: TERM });
    expect(sql).toMatch(
      /from "expert_types" left join "expert_type_links" on \("expert_type_links"\."type_slug" = "expert_types"\."slug" and "expert_type_links"\."expert_id" in \(select "id" from "experts" where exists/,
    );
    expect(sql).toMatch(/where "expert_types"\."slug" in \(\$\d+, \$\d+\)/);
    expect(sql).toMatch(
      /order by coalesce\(nullif\("expert_types"\."name_uz", ''\), "expert_types"\."name_en"\) asc, "expert_types"\."slug" asc$/,
    );
    expect(sql).not.toContain('limit');
    expect(params).toEqual([TERM, 'team-leader', 'engineer']);
  });

  it('names only families, counting the experts of their roles', () => {
    const { sql } = named('family', ['management']);
    expect(sql).toContain(
      'from "expert_types" "families" left join "expert_types" on coalesce("expert_types"."parent_slug", "expert_types"."slug") = "families"."slug"',
    );
    expect(sql).toContain(
      'left join "expert_type_links" on ("expert_type_links"."type_slug" = "expert_types"."slug"',
    );
    expect(sql).toContain('and "families"."parent_slug" is null');
  });

  it('keeps a category nobody under the other filters holds', () => {
    const { sql, params } = named('category', [TERM], { role: 'team-leader' });
    expect(sql).toMatch(
      /from "expert_categories" left join "experts" on \("experts"\."category_id" = "expert_categories"\."id" and exists/,
    );
    expect(sql).toMatch(/where "expert_categories"\."id" in \(\$\d+\)/);
    expect(params).toEqual(['team-leader', TERM]);
  });

  it('names a vocabulary value from its own vocabulary only', () => {
    const { sql, params } = named('company', [TERM, OTHER], { skill: TERM });
    expect(sql).toContain(
      'from "terms" left join (select "expert_id" as "expert_id", "organization_term_id" as "value" from "expert_experiences"',
    );
    expect(sql).toContain(
      '"pairs" on ("value" = "terms"."id" and "expert_id" in (select "id" from "experts"',
    );
    expect(sql).toMatch(/where \("terms"\."id" in \(\$\d+, \$\d+\) and "terms"\."kind" = \$\d+\)/);
    expect(sql).toMatch(/order by "terms"\."name" asc, "terms"\."id" asc$/);
    expect(params.slice(-3)).toEqual([TERM, OTHER, 'organization']);
  });

  it('keeps only values the facet could hold, once each', () => {
    expect(nameableValues('skill', [TERM, 'team-leader', TERM])).toEqual([TERM]);
    expect(nameableValues('role', ['team-leader', 'team-leader', 'engineer'])).toEqual([
      'team-leader',
      'engineer',
    ]);
  });

  it('answers nothing, without a query, when no value could be held', async () => {
    const repository = new FacetsRepository(STUB_DATABASE);
    await expect(
      repository.facet('skill', [], { ...OPTIONS, values: ['team-leader'] }),
    ).resolves.toEqual([]);
  });
});
