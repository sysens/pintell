import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const MIGRATION = join(
  import.meta.dirname,
  '..',
  '..',
  'migrations',
  '0037_expert_identity_by_profile.sql',
);

/** The migration's statements, one per breakpoint. */
function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

describe('migration 0037: an expert is one profile, not one name', () => {
  it('lets two experts share a name and keeps the name lookup indexed', () => {
    expect(statements()).toEqual([
      'ALTER TABLE "experts" DROP CONSTRAINT "experts_identity_key_key";',
      'CREATE INDEX "experts_identity_key_idx" ON "experts" USING btree ("identity_key");',
    ]);
  });

  it('touches no row and leaves the profile link unique', () => {
    const sql = readFileSync(MIGRATION, 'utf8');
    expect(sql).not.toMatch(/\b(?:UPDATE|DELETE|INSERT)\b/u);
    expect(sql).not.toContain('experts_linkedin_url_key');
  });
});
