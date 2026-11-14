import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { positionProfileShape } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

const MIGRATION = join(import.meta.dirname, '..', '..', 'migrations', '0024_position_profile.sql');

/** The migration's statements, one per breakpoint. */
function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

describe('migration 0024: what an RFP states about a position', () => {
  const added = statements();
  const columns = added.filter((line) => line.includes('ADD COLUMN'));

  it('adds one column per field of the contracts profile', () => {
    expect(columns).toHaveLength(Object.keys(positionProfileShape).length);
    expect(added).toContain('ALTER TABLE "expert_positions" ADD COLUMN "max_points" real;');
    expect(added).toContain('ALTER TABLE "expert_positions" ADD COLUMN "staff_group" text;');
  });

  it('rewrites no existing row', () => {
    // A constant default is stored in the catalogue, not in the rows; every other
    // column is nullable, so the rows already there are valid as they stand.
    expect(added).toContain(
      'ALTER TABLE "expert_positions" ADD COLUMN "is_team_leader" boolean DEFAULT false NOT NULL;',
    );
    expect(
      columns.filter((line) => line.includes('NOT NULL') && !line.includes('DEFAULT')),
    ).toEqual([]);
    expect(added.some((line) => /^(UPDATE|DELETE|DROP)\b/u.test(line))).toBe(false);
  });

  it('refuses a zero where the document was silent', () => {
    const check = added.find((line) => line.includes('expert_positions_profile_positive')) ?? '';
    expect(check).toContain('"max_points" > 0');
    expect(check).toContain('"general_experience_years" >= 1');
  });
});
