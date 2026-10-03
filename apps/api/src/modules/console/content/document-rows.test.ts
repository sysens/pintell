import { documents } from '@pintell/db/schema';
import { describe, expect, it } from 'vitest';

import { STUB_DATABASE } from '../../member/testing/stubs.js';
import { documentColumns } from './document-rows.js';

describe('document columns', () => {
  it('correlate every subquery with the outer document in a single-table select', () => {
    // The documents list selects from `documents` alone, where drizzle prints bare names.
    const { sql } = STUB_DATABASE.db.select(documentColumns).from(documents).toSQL();
    expect(sql.match(/= "documents"\."id"/g)).toHaveLength(4);
    expect(sql).not.toMatch(/= "id"[ )]/);
  });
});
