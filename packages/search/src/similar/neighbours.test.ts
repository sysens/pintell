import { describe, expect, it } from 'vitest';

import { flat, mockDb, testVector } from '../__fixtures__/sql.js';
import {
  mergeNeighbours,
  type NeighbourHit,
  neighbourEligibility,
  onePerWinner,
  similarityScore,
} from './neighbours.js';
import {
  duplicateCountQuery,
  neighbourQuery,
  pendingNeighboursQuery,
  storedNeighboursQuery,
} from './statements.js';

describe('neighbourEligibility', () => {
  it('gives an unclassified tender no neighbours rather than a list built from nothing', () => {
    expect(neighbourEligibility(null, null)).toEqual({ eligible: false, reason: 'unclassified' });
    expect(neighbourEligibility('unknown', null)).toEqual({
      eligible: false,
      reason: 'unclassified',
    });
  });

  it('requires the sub-direction inside Consulting, and `other` is not one', () => {
    expect(neighbourEligibility('consulting', null).eligible).toBe(false);
    expect(neighbourEligibility('consulting', 'other')).toEqual({
      eligible: false,
      reason: 'consulting_without_subcategory',
    });
    expect(neighbourEligibility('consulting', 'audit')).toEqual({
      eligible: true,
      scope: { category: 'consulting', subcategory: 'audit' },
    });
  });

  it('matches other directions on the direction alone', () => {
    expect(neighbourEligibility('construction', null)).toEqual({
      eligible: true,
      scope: { category: 'construction', subcategory: null },
    });
  });
});

describe('mergeNeighbours', () => {
  const hit = (awardNoticeId: string, score: number, passage = 'p'): NeighbourHit => ({
    awardNoticeId,
    chunkId: `${awardNoticeId}-${passage}`,
    score,
    passage,
  });

  it('keeps each award once, with the best passage any query found', () => {
    const merged = mergeNeighbours([
      [hit('A', 0.71, 'first'), hit('B', 0.8)],
      [hit('A', 0.86, 'better'), hit('C', 0.6)],
    ]);
    expect(merged.map((row) => [row.awardNoticeId, row.score, row.passage])).toEqual([
      ['A', 0.86, 'better'],
      ['B', 0.8, 'p'],
      ['C', 0.6, 'p'],
    ]);
  });

  it('orders ties by notice id, so a recomputation is reproducible', () => {
    expect(
      mergeNeighbours([[hit('Z', 0.7), hit('M', 0.7)]]).map((row) => row.awardNoticeId),
    ).toEqual(['M', 'Z']);
  });
});

describe('onePerWinner', () => {
  it('shows each winner once, with its best contract, and cuts afterwards', () => {
    const rows = [
      { awardNoticeId: 'A', winnerKey: 'elite stroy' },
      { awardNoticeId: 'B', winnerKey: 'elite stroy' },
      { awardNoticeId: 'C', winnerKey: null },
      { awardNoticeId: 'D', winnerKey: 'other firm' },
    ];
    expect(onePerWinner(rows, 5).map((row) => row.awardNoticeId)).toEqual(['A', 'C', 'D']);
    expect(onePerWinner(rows, 2).map((row) => row.awardNoticeId)).toEqual(['A', 'C']);
  });
});

describe('similarityScore', () => {
  it('turns a cosine distance into the 0–1 figure the contract carries', () => {
    expect(similarityScore(0.2)).toBeCloseTo(0.8);
    expect(similarityScore(1.4)).toBe(0);
  });
});

describe('neighbour SQL', () => {
  it('searches award chunks of other notices in the same direction, inside the index scan', () => {
    const query = neighbourQuery(mockDb, {
      vector: testVector(),
      noticeId: 'OP1',
      scope: { category: 'consulting', subcategory: 'engineering' },
      scan: 200,
      maxDistance: 0.5,
    }).toSQL();
    const sql = flat(query.sql);
    const inner = sql.slice(0, sql.indexOf(') "nearest"'));
    expect(inner).toContain('where ("chunks"."is_award" and "chunks"."embedding" is not null');
    expect(inner).toContain('"chunks"."owner_organization_id" is null');
    expect(inner).toContain('"chunks"."notice_id" <> $');
    expect(inner).toContain('"chunks"."category" = $');
    expect(inner).toContain('"chunks"."subcategory" = $');
    expect(inner).toMatch(/order by "distance" limit \$\d+$/);
    expect(sql).toContain('where "distance" <= $');
    expect(query.params).toEqual(
      expect.arrayContaining(['OP1', 'consulting', 'engineering', 200, 0.5]),
    );
  });

  it('measures rarity against the whole public corpus, not awards alone', () => {
    const sql = flat(
      duplicateCountQuery(mockDb, {
        vector: testVector(),
        noticeId: 'OP1',
        scan: 40,
        maxDistance: 0.07,
      }).toSQL().sql,
    );
    expect(sql).not.toContain('is_award');
    expect(sql).toContain('"chunks"."notice_id" is distinct from $');
    expect(sql).toContain('select count(distinct "source") from');
  });

  it('joins winners at read time and keeps only the current method’s rows', () => {
    const query = storedNeighboursQuery(mockDb, 'OP1', 1).toSQL();
    const sql = flat(query.sql);
    expect(sql).toContain(
      'inner join "contract_awards" on "contract_awards"."notice_id" = "similar_awards"."award_notice_id"',
    );
    expect(sql).toContain('"similar_awards"."algo_version" = $2');
    expect(sql).toContain('order by "similar_awards"."score" desc');
  });

  it('lists only indexed notices that can have neighbours and lack current ones', () => {
    const sql = flat(pendingNeighboursQuery(mockDb, { algoVersion: 1, limit: 50 }).toSQL().sql);
    expect(sql).toContain('"notices"."category" <> $');
    expect(sql).toContain('not exists (select 1 from "similar_awards"');
    expect(sql).toContain('"indexed_sources"."status" = $');
  });
});
