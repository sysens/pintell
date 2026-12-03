import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { OPPORTUNITY_NOTICE_TYPES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

const MIGRATION = join(
  import.meta.dirname,
  '..',
  '..',
  'migrations',
  '0040_open_calls_of_other_funders.sql',
);

describe("migration 0040: the other funders' calls are opportunities", () => {
  it('indexes open opportunities with the same literal list the queries state', () => {
    const sql = readFileSync(MIGRATION, 'utf8');
    const list = OPPORTUNITY_NOTICE_TYPES.map((type) => `'${type.replaceAll("'", "''")}'`).join(
      ', ',
    );
    expect(OPPORTUNITY_NOTICE_TYPES).toContain('Request for quotation');
    expect(sql).toContain(
      `CREATE INDEX "notices_open_opportunity_idx" ON "notices" USING btree ("deadline_at") WHERE "notices"."notice_type" in (${list});`,
    );
    expect(sql.indexOf('DROP INDEX "notices_open_opportunity_idx"')).toBeLessThan(
      sql.indexOf('CREATE INDEX "notices_open_opportunity_idx"'),
    );
  });
});
