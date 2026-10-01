import * as schema from '@pintell/db/schema';
import { drizzle } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';

import { type GroundingCount, summariseCorpusGrounding } from './corpus-grounding.js';
import { groundingCountsQuery, runCountsQuery } from './corpus-grounding-queries.js';

// Builds SQL without a connection; nothing here executes.
const db = drizzle.mock({ schema, casing: 'snake_case' });
const ALL = { from: null, to: null };

function count(overrides: Partial<GroundingCount> & Pick<GroundingCount, 'count'>): GroundingCount {
  return {
    kind: 'requirement',
    layer: 'L2',
    source: 'worldbank',
    period: '2026-09',
    evidence: 'body',
    grounding: 'verified',
    ...overrides,
  };
}

const ROWS: GroundingCount[] = [
  count({ layer: 'L1', grounding: 'verified', count: 40 }),
  count({ layer: 'L3', grounding: 'verified', count: 30, evidence: 'document', source: 'adb' }),
  count({ layer: 'L3', grounding: 'not_found', count: 10, evidence: 'document', source: 'adb' }),
  count({ layer: 'L2', grounding: 'not_found', count: 10, period: '2026-08' }),
  count({ layer: 'L2', grounding: 'unchecked', count: 10, kind: 'expert_position' }),
  count({ layer: 'L3', grounding: 'verified', count: 5, evidence: 'upload', source: 'ebrd' }),
];

describe('summariseCorpusGrounding', () => {
  const report = summariseCorpusGrounding(ROWS, [], ALL);

  it('rates grounded and not-found rows over the checked ones, unchecked over all', () => {
    expect(report.total).toEqual({
      verified: 75,
      notFound: 20,
      valueMismatch: 0,
      unchecked: 10,
      total: 105,
      checked: 95,
      groundedRate: 0.7895,
      notFoundRate: 0.2105,
      uncheckedShare: 0.0952,
    });
  });

  it('breaks the rates down by layer, source, month, kind and evidence in a stable order', () => {
    expect(report.byLayer.map((group) => [group.key, group.groundedRate])).toEqual([
      ['L1', 1],
      ['L2', 0],
      ['L3', 0.7778],
    ]);
    expect(report.bySource.map((group) => group.key)).toEqual(['worldbank', 'adb', 'ebrd']);
    expect(report.byPeriod.map((group) => [group.key, group.total])).toEqual([
      ['2026-08', 10],
      ['2026-09', 95],
    ]);
    expect(report.byKind.map((group) => group.key)).toEqual(['requirement', 'expert_position']);
    expect(report.byEvidence.map((group) => [group.key, group.notFoundRate])).toEqual([
      ['body', 0.2],
      ['document', 0.25],
      ['upload', 0],
    ]);
  });

  it('reports no rate, rather than zero, where nothing was checked', () => {
    const unchecked = summariseCorpusGrounding(
      [count({ grounding: 'unchecked', count: 3 })],
      [],
      ALL,
    );
    expect(unchecked.total).toMatchObject({ checked: 0, groundedRate: null, uncheckedShare: 1 });
    const empty = summariseCorpusGrounding([], [], { from: '2026-01', to: '2026-03' });
    expect(empty.total).toMatchObject({ total: 0, groundedRate: null, uncheckedShare: null });
    expect(empty.byLayer).toEqual([]);
    expect(empty.scope).toEqual({ from: '2026-01', to: '2026-03' });
  });

  it('counts runs by status', () => {
    const runs = summariseCorpusGrounding(
      [],
      [
        { status: 'ok', count: 120 },
        { status: 'failed', count: 4 },
      ],
      ALL,
    ).runs;
    expect(runs).toEqual({ total: 124, ok: 120, degraded: 0, failed: 4, running: 0 });
  });
});

describe('groundingCountsQuery', () => {
  it('counts all four extracted tables in the database, grouped, never row by row', () => {
    const { sql } = groundingCountsQuery(db, ALL).toSQL();
    for (const table of [
      'requirements',
      'expert_positions',
      'evaluation_criteria',
      'required_documents',
    ]) {
      expect(sql).toContain(
        `from "${table}" inner join "notices" on "notices"."id" = "${table}"."notice_id"`,
      );
    }
    expect(sql.split(' union all ')).toHaveLength(4);
    expect(sql).toContain('count(*) as "count"');
    expect(sql).toContain(`to_char("requirements"."created_at" at time zone 'UTC', 'YYYY-MM')`);
    expect(sql).toContain(
      `case when "requirements"."owner_organization_id" is not null then 'upload' when "requirements"."source_document_id" is not null then 'document' else 'body' end`,
    );
    expect(sql).toMatch(/group by "requirements"\."layer", "notices"\."source", to_char/);
    expect(sql).not.toContain('where');
  });

  it('keeps whole months of the range, both ends included', () => {
    const { sql, params } = groundingCountsQuery(db, { from: '2026-01', to: '2026-12' }).toSQL();
    expect(sql).toContain(
      'where ("requirements"."created_at" >= $2 and "requirements"."created_at" < $3)',
    );
    expect(params.slice(0, 3)).toEqual([
      'requirement',
      '2026-01-01T00:00:00.000Z',
      '2027-01-01T00:00:00.000Z',
    ]);
    const runs = runCountsQuery(db, { from: null, to: '2026-02' }).toSQL();
    expect(runs.sql).toContain('where "extraction_runs"."created_at" < $1');
    expect(runs.params).toEqual(['2026-03-01T00:00:00.000Z']);
  });
});
