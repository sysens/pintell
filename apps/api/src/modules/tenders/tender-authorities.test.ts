import { tenderAuthoritiesQuerySchema, tenderAuthoritiesSchema } from '@pintell/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { PassthroughCache, STUB_DATABASE } from '../member/testing/stubs.js';
import {
  authoritiesQuery,
  type AuthorityRow,
  TenderAuthoritiesRepository,
} from './tender-authorities.repository.js';
import { DEFAULT_AUTHORITY_LIMIT, TenderAuthoritiesService } from './tender-authorities.service.js';

const dialect = new PgDialect({ casing: 'snake_case' });

class FakeAuthorities extends TenderAuthoritiesRepository {
  readonly searches: { q: string | undefined; limit: number }[] = [];

  constructor(private readonly rows: AuthorityRow[]) {
    super(STUB_DATABASE);
  }

  override search(q: string | undefined, limit: number): Promise<AuthorityRow[]> {
    this.searches.push({ q, limit });
    return Promise.resolve(this.rows);
  }
}

function service(rows: AuthorityRow[] = []) {
  const repository = new FakeAuthorities(rows);
  const cache = new PassthroughCache();
  return { repository, cache, authorities: new TenderAuthoritiesService(repository, cache) };
}

describe('authoritiesQuery', () => {
  it('lists trimmed names the authority filter accepts, most notices first', () => {
    const query = dialect.sqlToQuery(authoritiesQuery(undefined, 20));
    expect(query.sql).toBe(
      'select btrim("notices"."contact_organization") as name, count(*)::int as count from "notices" where char_length(btrim("notices"."contact_organization")) between 2 and 300 group by 1 order by 2 desc, 1 limit $1',
    );
    expect(query.params).toEqual([20]);
  });

  it('matches any part of the name with LIKE wildcards taken literally', () => {
    const query = dialect.sqlToQuery(authoritiesQuery('50%_off\\', 5));
    expect(query.sql).toContain('and btrim("notices"."contact_organization") ilike $1');
    expect(query.params).toEqual(['%50\\%\\_off\\\\%', 5]);
  });
});

describe('TenderAuthoritiesService', () => {
  it('lists the most frequent authorities for a blank search, at the default limit', async () => {
    const { repository, cache, authorities } = service([
      { name: 'Ministry of Finance', count: 96 },
      { name: 'Ministry of Health', count: 40 },
    ]);
    const result = await authorities.authorities(tenderAuthoritiesQuerySchema.parse({ q: '  ' }));
    expect(tenderAuthoritiesSchema.parse(result)).toEqual(result);
    expect(result.items).toEqual([
      { value: 'Ministry of Finance', count: 96, label: null },
      { value: 'Ministry of Health', count: 40, label: null },
    ]);
    expect(repository.searches).toEqual([{ q: undefined, limit: DEFAULT_AUTHORITY_LIMIT }]);
    expect(cache.namespaces).toEqual(['tenders:authorities']);
  });

  it('searches case-insensitively at the requested limit and drops blank names', async () => {
    const { repository, authorities } = service([
      { name: 'Ministry of Finance', count: 96 },
      { name: '   ', count: 3 },
    ]);
    const result = await authorities.authorities(
      tenderAuthoritiesQuerySchema.parse({ q: ' MinIstry ', limit: '5' }),
    );
    expect(repository.searches).toEqual([{ q: 'ministry', limit: 5 }]);
    expect(result.items.map((item) => item.value)).toEqual(['Ministry of Finance']);
  });
});
