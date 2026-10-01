import { describe, expect, it } from 'vitest';

import { flat, mockDb, testVector } from '../__fixtures__/sql.js';
import {
  deleteExpiredQuery,
  exactHitQuery,
  pruneQuery,
  semanticCandidatesQuery,
  upsertEntryQuery,
} from './statements.js';

const NOW = new Date('2026-09-24T09:00:00Z');

describe('exactHitQuery', () => {
  it('finds a fresh entry by scope and question hash and counts the hit in the same statement', () => {
    const query = exactHitQuery(
      mockDb,
      { scopeKey: 'uz|OP1|-', questionHash: 'chat:answer:v2:ab' },
      NOW,
    ).toSQL();
    const sql = flat(query.sql);
    expect(sql).toMatch(
      /^update "answer_cache" set "hit_count" = "answer_cache"\."hit_count" \+ 1, "last_hit_at" = \$1/,
    );
    expect(sql).toContain(
      '"answer_cache"."scope_key" = $2 and "answer_cache"."question_hash" = $3',
    );
    expect(sql).toContain('"answer_cache"."expires_at" > $4');
    expect(sql).toContain('returning "id", "answer", "created_at", "model"');
    expect(query.params).toEqual([
      NOW.toISOString(),
      'uz|OP1|-',
      'chat:answer:v2:ab',
      NOW.toISOString(),
    ]);
  });
});

describe('semanticCandidatesQuery', () => {
  const query = semanticCandidatesQuery(mockDb, {
    scopeKey: 'uz|OP1|-',
    vector: testVector(),
    now: NOW,
    maxDistance: 0.08,
    limit: 3,
  }).toSQL();
  const sql = flat(query.sql);

  it('searches nearest stored questions inside the scope only', () => {
    expect(sql).toContain(
      '"embedding" <=> $1::vector as "distance" from "answer_cache" where ("answer_cache"."scope_key" = $2',
    );
    expect(sql).toContain('"answer_cache"."expires_at" > $3');
    expect(sql).toMatch(/order by "distance" limit \$4\) "nearest"/);
  });

  it('keeps only candidates above the similarity floor, nearest first', () => {
    expect(sql).toContain('where "distance" <= $5');
    expect(query.params).toContain(0.08);
    expect(sql.endsWith('order by "distance" asc, "answer_cache"."id" asc')).toBe(true);
  });
});

describe('upsertEntryQuery', () => {
  it('overwrites the same question in the same scope and resets its hit count', () => {
    const sql = flat(
      upsertEntryQuery(mockDb, {
        scopeKey: 'uz|OP1|-',
        questionHash: 'h',
        questionNormalized: 'q',
        locale: 'uz',
        embedding: testVector(),
        answer: { version: 'v2' },
        createdAt: NOW,
        expiresAt: NOW,
      }).toSQL().sql,
    );
    expect(sql).toContain('on conflict ("scope_key","question_hash") do update set');
    expect(sql).toContain('"answer" = excluded."answer"');
    expect(sql).toContain('"hit_count" = $');
    expect(sql).toContain('"last_hit_at" = $');
  });
});

describe('sweeping', () => {
  it('deletes expired entries', () => {
    expect(flat(deleteExpiredQuery(mockDb, NOW).toSQL().sql)).toBe(
      'delete from "answer_cache" where "answer_cache"."expires_at" <= $1 returning "id"',
    );
  });

  it('keeps only the newest entries beyond the cap', () => {
    const query = pruneQuery(mockDb, 5_000).toSQL();
    expect(flat(query.sql)).toContain(
      'where "answer_cache"."id" in (select "id" from "answer_cache" order by "answer_cache"."created_at" desc, "answer_cache"."id" desc offset $1)',
    );
    expect(query.params).toEqual([5_000]);
  });
});
