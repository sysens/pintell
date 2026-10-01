import { and, type Query } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { flat, render } from '../__fixtures__/sql.js';
import { type ChunkFilters, chunkConditions, isSelective, visibleTo } from './filters.js';

function where(filters: ChunkFilters): Query {
  const condition = and(...chunkConditions(filters));
  if (condition === undefined) {
    throw new Error('chunkConditions returned nothing');
  }
  const query = render(condition);
  return { sql: flat(query.sql), params: query.params };
}

describe('visibility', () => {
  it('shows an anonymous reader public chunks only', () => {
    expect(render(visibleTo(null)).sql).toBe('"chunks"."owner_organization_id" is null');
  });

  it('shows an organization public chunks and its own uploads, nothing else', () => {
    const query = render(visibleTo('org_2abc'));
    expect(query.sql).toBe(
      '("chunks"."owner_organization_id" is null or "chunks"."owner_organization_id" = $1)',
    );
    expect(query.params).toEqual(['org_2abc']);
  });

  it('is present even when no other filter is', () => {
    expect(chunkConditions({ organizationId: null })).toHaveLength(1);
    expect(where({ organizationId: 'org_1' }).sql).toContain('"owner_organization_id" is null or');
  });

  it('is present alongside every other filter', () => {
    const { sql } = where({
      organizationId: null,
      noticeId: 'OP00460945',
      documentIds: ['6f1c1f1e-6b3a-5a2c-9a70-2f0e51f4a1d2'],
      category: 'consulting',
      subcategory: 'audit',
      sourceTypes: ['document'],
      isAward: false,
    });
    expect(sql.startsWith('("chunks"."owner_organization_id" is null and')).toBe(true);
  });
});

describe('chunkConditions', () => {
  it('scopes a notice to its body and every document it links', () => {
    const { sql, params } = where({ organizationId: null, noticeId: 'OP1' });
    expect(sql).toContain(
      '("chunks"."notice_id" = $1 or "chunks"."document_id" in (select "notice_documents"."document_id" from "notice_documents" where "notice_documents"."notice_id" = $2))',
    );
    expect(params).toEqual(['OP1', 'OP1']);
  });

  it('states the award predicate literally, so the partial HNSW index can be chosen', () => {
    const awards = where({ organizationId: null, isAward: true });
    expect(awards.sql).toContain('and "chunks"."is_award"');
    expect(awards.params).toEqual([]);
    expect(where({ organizationId: null, isAward: false }).sql).toContain(
      'not "chunks"."is_award"',
    );
  });

  it('restricts an explicitly empty document list to nothing', () => {
    expect(where({ organizationId: null, documentIds: [] }).sql).toContain('false');
  });

  it('binds category, subcategory and source types as parameters', () => {
    const { sql, params } = where({
      organizationId: null,
      category: 'consulting',
      subcategory: 'engineering',
      sourceTypes: ['notice', 'award'],
    });
    expect(sql).toContain('"chunks"."category" = $1');
    expect(sql).toContain('"chunks"."subcategory" = $2');
    expect(sql).toContain('"chunks"."source_type" in ($3, $4)');
    expect(params).toEqual(['consulting', 'engineering', 'notice', 'award']);
  });
});

describe('isSelective', () => {
  it('does not count visibility: public chunks are nearly all of them', () => {
    expect(isSelective({ organizationId: 'org_1' })).toBe(false);
  });

  it('counts any narrowing filter', () => {
    expect(isSelective({ organizationId: null, noticeId: 'OP1' })).toBe(true);
    expect(isSelective({ organizationId: null, isAward: false })).toBe(true);
    expect(isSelective({ organizationId: null, category: 'it' })).toBe(true);
  });
});
