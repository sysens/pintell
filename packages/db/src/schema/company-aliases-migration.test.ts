import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const MIGRATION = join(import.meta.dirname, '..', '..', 'migrations', '0037_company_aliases.sql');

/** The migration's statements, one per breakpoint. */
function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

describe('migration 0037: one firm, many spellings', () => {
  const added = statements();

  it('only creates the alias table and its index, so it is safe on a filled database', () => {
    expect(added).toHaveLength(2);
    expect(added[0]).toMatch(/^CREATE TABLE "company_aliases"/u);
    expect(added[1]).toMatch(/^CREATE INDEX "company_aliases_firm_key_idx" ON "company_aliases"/u);
  });

  it('never maps a key to itself, so a firm key is never an alias', () => {
    expect(added[0]).toMatch(
      /CHECK \("company_aliases"\."name_key" <> "company_aliases"\."firm_key"\)/u,
    );
  });
});
