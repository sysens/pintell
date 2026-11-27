import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AI_FEATURES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

const MIGRATION = join(import.meta.dirname, '..', '..', 'migrations', '0030_expert_lookups.sql');

/** The migration's statements, one per breakpoint. */
function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

describe('migration 0030: the lookups of an expert`s present work and contacts', () => {
  const added = statements();

  it('adds the lookup feature without using it in the transaction that adds it', () => {
    const feature = `ALTER TYPE "public"."ai_feature" ADD VALUE 'expert_lookup' BEFORE 'other';`;
    expect(added).toContain(feature);
    expect(AI_FEATURES.slice(-2)).toEqual(['expert_lookup', 'other']);
    // The migrator applies every pending file in one transaction, where a value
    // just added to an enum cannot be used yet.
    for (const statement of added.filter((line) => line !== feature)) {
      expect(statement).not.toContain(`'expert_lookup'`);
    }
  });

  it('keeps one lookup per expert, removed with the expert', () => {
    const table = added.find((line) => line.startsWith('CREATE TABLE "expert_lookups"'));
    expect(table).toContain('"expert_id" uuid PRIMARY KEY NOT NULL');
    expect(added.join('\n')).toContain(
      'FOREIGN KEY ("expert_id") REFERENCES "public"."experts"("id") ON DELETE cascade',
    );
  });

  it('outlives whoever asked: an organization or a member removed leaves the lookup', () => {
    const keys = added.filter((line) => line.includes('FOREIGN KEY')).join('\n');
    expect(keys).toContain('REFERENCES "public"."organizations"("id") ON DELETE set null');
    expect(keys).toContain('REFERENCES "public"."users"("id") ON DELETE set null');
  });

  it('serves an organization`s count of a day from an index', () => {
    expect(added).toContain(
      'CREATE INDEX "expert_lookups_organization_idx" ON "expert_lookups" USING btree ("organization_id","checked_at" DESC NULLS FIRST);',
    );
  });

  it('touches no table that already holds rows', () => {
    expect(added.some((line) => /^(UPDATE|DELETE|DROP)\b/u.test(line))).toBe(false);
    expect(
      added
        .filter((line) => line.startsWith('ALTER TABLE'))
        .every((line) => line.startsWith('ALTER TABLE "expert_lookups"')),
    ).toBe(true);
  });
});
