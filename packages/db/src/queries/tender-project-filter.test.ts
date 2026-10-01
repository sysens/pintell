import { tenderFiltersSchema } from '@pintell/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { tenderFilterWhere } from './tender-filters.js';
import { containsPattern, projectCondition } from './tender-project-filter.js';

const dialect = new PgDialect({ casing: 'snake_case' });
const now = new Date('2026-09-24T08:00:00.000Z');

function render(query: Record<string, string>) {
  const where = tenderFilterWhere(tenderFiltersSchema.parse(query), now);
  return where === undefined ? null : dialect.sqlToQuery(where);
}

describe('projectCondition', () => {
  it('adds nothing without a project filter', () => {
    expect(projectCondition({})).toBeUndefined();
  });

  it('reads every project filter through one correlated EXISTS', () => {
    const query = render({
      projectTeamLead: 'ivanova',
      projectStatus: 'active',
      projectAgency: 'Ministry of Energy',
      projectAmountMin: '1000000',
      projectAmountMax: '5000000.5',
    });
    expect(query?.sql.match(/exists \(/gu)).toHaveLength(1);
    expect(query?.sql).toContain('"projects"."id" = "notices"."project_id"');
    expect(query?.sql).toContain('"projects"."team_lead_raw" ilike');
    expect(query?.sql).toContain('lower("projects"."status") = lower(');
    expect(query?.sql).toContain('"projects"."total_amount_usd" >=');
    expect(query?.sql).toContain('"projects"."total_amount_usd" <=');
    expect(query?.params).toEqual([
      '%ivanova%',
      'active',
      '%Ministry of Energy%',
      '1000000',
      '5000000.5',
    ]);
  });

  it('tells a mirrored project from one that is not', () => {
    expect(render({ hasProject: 'true' })?.sql).toMatch(/^exists \(select 1 from "projects"/u);
    expect(render({ hasProject: 'false' })?.sql).toMatch(/^not exists \(/u);
  });

  it('matches nothing for attributes of a project that is not mirrored', () => {
    expect(render({ hasProject: 'false', projectStatus: 'active' })?.sql).toBe('false');
  });

  it('rejects a reversed financing range at the contract', () => {
    const parsed = tenderFiltersSchema.safeParse({ projectAmountMin: '10', projectAmountMax: '5' });
    expect(parsed.success).toBe(false);
  });
});

describe('containsPattern', () => {
  it('escapes the LIKE wildcards and the escape character itself', () => {
    expect(containsPattern('50%_a\\b')).toBe('%50\\%\\_a\\\\b%');
  });
});
