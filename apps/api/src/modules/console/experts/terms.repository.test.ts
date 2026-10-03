import { describe, expect, it } from 'vitest';

import { STUB_DATABASE } from '../../member/testing/stubs.js';
import { termSearchQuery } from './terms.repository.js';

/** Rendered on the stub handle: toSQL() builds the statement without connecting. */
function search(key: string | null): string {
  return termSearchQuery(STUB_DATABASE.db, 'job', key, 100).toSQL().sql.replace(/\s+/g, ' ');
}

describe('term type-ahead', () => {
  it('orders by usage then name when nothing is typed, with no position-0 rank', () => {
    expect(search(null)).toMatch(/order by 4 desc, "terms"\."name" asc limit \$\d+$/);
  });

  it('ranks exact, prefix and anywhere matches first when a key is typed', () => {
    expect(search('engineer')).toContain('order by case when "terms"."normalized_name" = $');
  });

  it('counts the experts of the outer term, not of the inner row', () => {
    const sql = search(null);
    expect(sql).toContain('"term_id" = "terms"."id"');
    expect(sql).toContain('"terms"."id" in ("organization_term_id", "job_term_id"');
    expect(sql).not.toMatch(/= "id"|(?<!\.)"id" in \(/);
  });
});
