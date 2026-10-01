import { describe, expect, it } from 'vitest';

import { STUB_DATABASE } from '../../member/testing/stubs.js';
import { buildDuplicateQuery, type DuplicateProbe } from './notice-duplicates.repository.js';

const EMPTY: DuplicateProbe = { ids: [], reference: null, title: null, excludeId: null };

/** Rendered on the stub handle: toSQL() builds the statement without connecting. */
function orderBy(probe: DuplicateProbe): string {
  const query = buildDuplicateQuery(STUB_DATABASE.db, probe);
  if (query === null) {
    throw new Error('expected a query');
  }
  const { sql } = query.toSQL();
  return sql.slice(sql.lastIndexOf(' order by '));
}

describe('duplicate lookup', () => {
  it('asks nothing when the probe names nothing', () => {
    expect(buildDuplicateQuery(STUB_DATABASE.db, EMPTY)).toBeNull();
  });

  // Postgres reads a bare constant in ORDER BY as a column position ("position 0 is not in select list").
  it('orders a bank-number lookup without a title by the id match only', () => {
    const order = orderBy({ ...EMPTY, ids: ['ADB-CSRN-125725'], reference: '125725' });
    expect(order).toMatch(
      /^ order by coalesce\("notices"\."id" in \(\$\d+\), false\) desc, "notices"\."id" limit \$\d+$/,
    );
    expect(order).not.toContain('word_similarity');
  });

  it('orders a title-only lookup by likeness, with no constant id flag', () => {
    const order = orderBy({ ...EMPTY, title: 'Road rehabilitation' });
    expect(order).toMatch(
      /^ order by word_similarity\(\$\d+, "notices"\."title"\) desc, "notices"\."id" limit \$\d+$/,
    );
    expect(order).not.toContain('false');
  });

  it('puts the exact id first, then the closest title', () => {
    const order = orderBy({ ...EMPTY, ids: ['OP0001'], title: 'Road rehabilitation' });
    expect(order.indexOf('coalesce(')).toBeLessThan(order.indexOf('word_similarity('));
  });
});
