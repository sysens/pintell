import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AI_FEATURES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

const MIGRATION = join(
  import.meta.dirname,
  '..',
  '..',
  'migrations',
  '0029_expert_search_evidence.sql',
);

/** The migration's statements, one per breakpoint. */
function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

describe('migration 0029: the evidence checks of an expert search', () => {
  const added = statements();

  it('adds the evidence feature without using it in the transaction that adds it', () => {
    const feature = `ALTER TYPE "public"."ai_feature" ADD VALUE 'expert_evidence' BEFORE 'other';`;
    expect(added).toContain(feature);
    expect(AI_FEATURES.indexOf('expert_evidence')).toBeLessThan(AI_FEATURES.indexOf('other'));
    // The migrator applies every pending file in one transaction, where a value
    // just added to an enum cannot be used yet.
    for (const statement of added.filter((line) => line !== feature)) {
      expect(statement).not.toContain(`'expert_evidence'`);
    }
  });

  it('keeps one check per search, position and expert', () => {
    const table = added.find((line) => line.startsWith('CREATE TABLE "expert_search_evidence"'));
    expect(table).toContain('PRIMARY KEY("search_id","position_id","expert_id")');
    expect(table).toContain(`CHECK ("expert_search_evidence"."position_id" ~ '^p[0-9]{1,4}$')`);
  });

  it('removes the checks with their search and with their expert', () => {
    const keys = added.filter((line) => line.includes('FOREIGN KEY'));
    expect(keys).toHaveLength(2);
    expect(keys.join('\n')).toContain(
      'REFERENCES "public"."expert_searches"("id") ON DELETE cascade',
    );
    expect(keys.join('\n')).toContain('REFERENCES "public"."experts"("id") ON DELETE cascade');
    // Deleting an expert must not scan every check to find its own.
    expect(added).toContain(
      'CREATE INDEX "expert_search_evidence_expert_idx" ON "expert_search_evidence" USING btree ("expert_id");',
    );
  });

  it('touches no table that already holds rows', () => {
    expect(added.some((line) => /^(UPDATE|DELETE|DROP)\b/u.test(line))).toBe(false);
    expect(
      added
        .filter((line) => line.startsWith('ALTER TABLE'))
        .every((line) => line.startsWith('ALTER TABLE "expert_search_evidence"')),
    ).toBe(true);
  });
});
