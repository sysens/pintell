import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BANK_OPPORTUNITY_NOTICE_TYPES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

const MIGRATION = join(
  import.meta.dirname,
  '..',
  '..',
  'migrations',
  '0031_tender_audit_fixes.sql',
);

/** The migration's statements, one per breakpoint, comments removed. */
function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) =>
      statement
        .split('\n')
        .filter((line) => !line.startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((statement) => statement !== '');
}

describe('migration 0031: prequalification, accent-free search and one spelling per country', () => {
  const applied = statements();
  const position = (start: string) => applied.findIndex((line) => line.startsWith(start));

  it('indexed open opportunities with the literal list the queries then stated', () => {
    // The banks' three types; 0040 adds the other funders' (open-call-migration.test.ts).
    const list = BANK_OPPORTUNITY_NOTICE_TYPES.map((type) => `'${type}'`).join(', ');
    expect(BANK_OPPORTUNITY_NOTICE_TYPES).toContain('Invitation for Prequalification');
    expect(applied).toContain(
      `CREATE INDEX "notices_open_opportunity_idx" ON "notices" USING btree ("deadline_at") WHERE "notices"."notice_type" in (${list});`,
    );
    expect(position('DROP INDEX "notices_open_opportunity_idx"')).toBeLessThan(
      position('CREATE INDEX "notices_open_opportunity_idx"'),
    );
  });

  it('declares the accent fold before the column that calls it', () => {
    const fold = position('CREATE OR REPLACE FUNCTION immutable_unaccent(text)');
    const column = position('ALTER TABLE "notices" ADD COLUMN "search_vector"');
    expect(fold).toBeGreaterThanOrEqual(0);
    expect(fold).toBeLessThan(column);
    // A generated column may only call IMMUTABLE functions; the dictionary is
    // named with its schema so the function does not depend on the search path.
    expect(applied[fold]).toContain('IMMUTABLE');
    expect(applied[fold]).toContain("public.unaccent('public.unaccent'::regdictionary, $1)");
  });

  it('folds every weighted part of the vector and indexes it again', () => {
    const column = applied[position('ALTER TABLE "notices" ADD COLUMN "search_vector"')] ?? '';
    expect(column.match(/to_tsvector\('english', immutable_unaccent\(/gu)).toHaveLength(3);
    expect(column).toContain('GENERATED ALWAYS AS');
    expect(column).toContain('STORED');
    // Dropping the column dropped its index with it.
    expect(position('CREATE INDEX "notices_search_vector_idx"')).toBeGreaterThan(
      position('ALTER TABLE "notices" ADD COLUMN "search_vector"'),
    );
  });

  it('rewrites stored country spellings in both columns, and nothing else', () => {
    const updates = applied.filter((line) => line.includes('UPDATE "notices"'));
    expect(updates).toHaveLength(2);
    expect(updates[0]).toContain('SET "country" = spelling.canonical');
    expect(updates[1]).toContain('SET "countries" =');
    for (const update of updates) {
      expect(update).toContain("('Turkey', 'Turkiye')");
      expect(update).toContain("('Côte d’Ivoire', 'Cote d''Ivoire')");
      expect(update).toContain("('Bosnia And Herzegovina', 'Bosnia and Herzegovina')");
    }
    expect(applied.some((line) => /^(DELETE|TRUNCATE)\b/u.test(line))).toBe(false);
  });
});
