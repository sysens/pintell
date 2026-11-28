import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { tenderOrderBy } from './tender-order.js';
import { noticeSearchQuery, searchCondition, searchedIds } from './tender-search.js';

const dialect = new PgDialect({ casing: 'snake_case' });

describe('noticeSearchQuery', () => {
  it('folds accents the way the stored vector does', () => {
    const query = dialect.sqlToQuery(noticeSearchQuery('électrification'));
    expect(query.sql).toBe("websearch_to_tsquery('english', immutable_unaccent($1))");
    expect(query.params).toEqual(['électrification']);
  });
});

describe('searchedIds', () => {
  it('reads a notice or project id as typed and in capitals', () => {
    expect(searchedIds('OP00477669')).toEqual(['OP00477669']);
    expect(searchedIds(' op00477669 ')).toEqual(['op00477669', 'OP00477669']);
    expect(searchedIds('P162263')).toEqual(['P162263']);
    // AIIB ids carry a lower-case hash; the id as typed is always a candidate.
    expect(searchedIds('AIIB-cff23c6a79d676ca3393d3c9')).toContain('AIIB-cff23c6a79d676ca3393d3c9');
  });

  it('puts a bare bank number under every bank prefix', () => {
    const ids = searchedIds('39962859');
    expect(ids).toContain('EBRD-39962859');
    expect(ids).toContain('ADB-CSRN-39962859');
    expect(ids).toContain('ADB-TENDER-39962859');
    expect(ids).toContain('OP39962859');
  });

  it('reads the project number ADB prints in its stored form', () => {
    expect(searchedIds('E-060160-001')).toContain('60160-001');
    expect(searchedIds('60160-001')).toEqual(['60160-001']);
  });

  it('names no id for a word, a phrase or text without a digit', () => {
    expect(searchedIds('road')).toEqual([]);
    expect(searchedIds('road rehabilitation 2026')).toEqual([]);
    expect(searchedIds("' OR 1=1 --")).toEqual([]);
    expect(searchedIds('a1')).toEqual([]);
  });
});

describe('searchCondition', () => {
  it('is the text search alone for words', () => {
    const query = dialect.sqlToQuery(searchCondition('rural roads'));
    expect(query.sql).toBe(
      '"notices"."search_vector" @@ websearch_to_tsquery(\'english\', immutable_unaccent($1))',
    );
  });

  it('also finds the notice or project an id names, by index', () => {
    const query = dialect.sqlToQuery(searchCondition('op00477669'));
    expect(query.sql).toContain('"notices"."search_vector" @@');
    expect(query.sql).toContain('or "notices"."id" in ($2, $3)');
    expect(query.sql).toContain('or "notices"."project_id" in ($4, $5)');
    expect(query.params).toEqual([
      'op00477669',
      'op00477669',
      'OP00477669',
      'op00477669',
      'OP00477669',
    ]);
  });
});

describe('tenderOrderBy with an id search', () => {
  it('lists the named notice ahead of the text matches', () => {
    const [first, second] = tenderOrderBy(undefined, 'OP00477669').map(
      (part) => dialect.sqlToQuery(part).sql,
    );
    expect(first).toBe('("notices"."id" in ($1)) desc');
    expect(second).toContain('ts_rank_cd');
  });
});
