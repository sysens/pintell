import { describe, expect, it } from 'vitest';

import { flat, mockDb, testVector } from '../__fixtures__/sql.js';
import type { ChunkFilters } from './filters.js';
import { denseQuery, LEXICAL_RANK_CAP, lexicalQuery, referenceQuery } from './queries.js';
import { spanQuery } from './spans.js';

const scoped: ChunkFilters = { organizationId: 'org_1', noticeId: 'OP1', category: 'consulting' };

describe('denseQuery', () => {
  const query = denseQuery(mockDb, {
    vector: testVector(),
    filters: scoped,
    candidates: 40,
  }).toSQL();
  const sql = flat(query.sql);

  it('orders the inner scan by the cosine operator on a vector parameter, with a LIMIT — the shape HNSW serves', () => {
    expect(sql).toContain(
      '(select "id", "embedding" <=> $1::vector as "distance" from "chunks" where',
    );
    expect(sql).toMatch(/order by "distance" limit \$\d+\) "nearest"/);
    expect(query.params).toContain(40);
  });

  it('applies the filters inside the index scan, not to its results', () => {
    const inner = sql.slice(0, sql.indexOf(') "nearest"'));
    expect(inner).toContain('"chunks"."embedding" is not null');
    expect(inner).toContain(
      '"chunks"."owner_organization_id" is null or "chunks"."owner_organization_id" = $',
    );
    expect(inner).toContain('"chunks"."notice_id" = $');
    expect(inner).toContain('"chunks"."category" = $');
  });

  it('sorts again outside the scan, because a relaxed iterative scan may return rows out of order', () => {
    expect(sql).toMatch(/\) "nearest" inner join "chunks" on "chunks"\."id" = "nearest"\."id"/);
    expect(sql.endsWith('order by "distance" asc, "chunks"."id" asc')).toBe(true);
  });

  it('joins the notice and document for titles and tender state', () => {
    expect(sql).toContain('left join "notices" on "notices"."id" = "chunks"."notice_id"');
    expect(sql).toContain('left join "documents" on "documents"."id" = "chunks"."document_id"');
  });

  it('sends the vector as one parameter in pgvector text form', () => {
    const vector = query.params[0];
    expect(typeof vector === 'string' && vector.startsWith('[') && vector.endsWith(']')).toBe(true);
  });
});

describe('lexicalQuery with alternatives', () => {
  it('matches a passage that has any one of the queries', () => {
    const query = lexicalQuery(mockDb, {
      query: 'tajriba talab',
      alternatives: ['minimum qualifications', 'years experience'],
      filters: scoped,
      candidates: 20,
    }).toSQL();
    expect(flat(query.sql)).toMatch(
      /"search_vector" @@ \(websearch_to_tsquery\(\$\d+::regconfig, \$\d+\) \|\| websearch_to_tsquery\(\$\d+::regconfig, \$\d+\) \|\| websearch_to_tsquery\(\$\d+::regconfig, \$\d+\)\)/u,
    );
    expect(query.params).toEqual(
      expect.arrayContaining(['tajriba talab', 'minimum qualifications', 'years experience']),
    );
  });
});

describe('lexicalQuery', () => {
  const query = lexicalQuery(mockDb, {
    query: 'annual turnover',
    filters: scoped,
    candidates: 20,
  }).toSQL();
  const sql = flat(query.sql);

  it('matches the stored tsvector with websearch syntax in the english configuration', () => {
    expect(sql).toContain('"chunks"."search_vector" @@ websearch_to_tsquery($');
    expect(query.params).toContain('english');
    expect(query.params).toContain('annual turnover');
  });

  it('ranks only a capped sample of the matches', () => {
    expect(sql).toMatch(/\) limit \$\d+\) "matched"/);
    expect(query.params).toContain(LEXICAL_RANK_CAP);
    expect(sql).toContain('ts_rank_cd("chunks"."search_vector", websearch_to_tsquery(');
    expect(sql).toMatch(/order by "rank" desc, "chunks"\."id" asc limit \$\d+$/);
  });

  it('carries the visibility predicate into the match', () => {
    const inner = sql.slice(0, sql.indexOf(') "matched"'));
    expect(inner).toContain('"chunks"."owner_organization_id" is null or');
  });

  it('accepts a smaller cap', () => {
    const capped = lexicalQuery(mockDb, {
      query: 'x',
      filters: scoped,
      candidates: 5,
      rankCap: 50,
    }).toSQL();
    expect(capped.params).toContain(50);
  });
});

describe('referenceQuery', () => {
  const query = referenceQuery(mockDb, {
    codes: ['TRIP-CS-01', 'UZ-MOF-42'],
    filters: { organizationId: null },
    limit: 5,
  }).toSQL();
  const sql = flat(query.sql);

  it('reads only the opening passage of a notice body', () => {
    expect(sql).toContain('"chunks"."document_id" is null and "chunks"."ordinal" = $1');
  });

  it('matches every code against the reference and the title, never the body', () => {
    expect(sql).toContain('"notices"."bid_reference" ilike $');
    expect(sql).toContain('"notices"."title" ilike $');
    expect(sql).not.toContain('body_html');
    expect(query.params).toEqual(expect.arrayContaining(['%TRIP-CS-01%', '%UZ-MOF-42%']));
  });

  it('puts an exact reference first and stays bounded', () => {
    expect(sql).toContain(
      'order by case when upper(coalesce("notices"."bid_reference", \'\')) in ($',
    );
    expect(query.params).toEqual(expect.arrayContaining(['TRIP-CS-01', 'UZ-MOF-42', 5]));
  });

  it('keeps the visibility predicate', () => {
    expect(sql).toContain('"chunks"."owner_organization_id" is null');
  });

  it('refuses to run without a code', () => {
    expect(() =>
      referenceQuery(mockDb, { codes: [], filters: { organizationId: null }, limit: 5 }),
    ).toThrow(RangeError);
  });
});

describe('spanQuery', () => {
  it('reads the spans of exactly the pages asked for, in reading order', () => {
    const query = spanQuery(mockDb, [
      { documentId: '6f1c1f1e-6b3a-5a2c-9a70-2f0e51f4a1d2', page: 3 },
      { documentId: '6f1c1f1e-6b3a-5a2c-9a70-2f0e51f4a1d2', page: 4 },
    ]).toSQL();
    expect(flat(query.sql)).toContain(
      'where ("document_spans"."document_id", "document_spans"."page") in (($1::uuid, $2::int), ($3::uuid, $4::int))',
    );
    expect(flat(query.sql)).toContain('"document_spans"."ordinal" asc');
  });

  it('refuses an empty page list', () => {
    expect(() => spanQuery(mockDb, [])).toThrow(RangeError);
  });
});
