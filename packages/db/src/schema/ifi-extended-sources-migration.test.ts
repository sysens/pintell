import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { NOTICE_SOURCES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

const MIGRATION = join(
  import.meta.dirname,
  '..',
  '..',
  'migrations',
  '0026_ifi_extended_sources.sql',
);

/** The migration's statements, one per breakpoint. */
function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

const MIRROR_ONLY = ['ungm', 'isdb', 'afdb', 'ec', 'ted', 'iadb', 'grantsgov'];

describe('migration 0026: the funders only the IFI Aggregator mirror brings', () => {
  it('adds each value before `other`, safe to re-run, and nothing else', () => {
    // Values only, so nothing in the same transaction uses one before it commits;
    // IF NOT EXISTS lets a database that already holds a value apply it all the same.
    expect(statements()).toEqual(
      MIRROR_ONLY.map(
        (value) =>
          `ALTER TYPE "public"."notice_source" ADD VALUE IF NOT EXISTS '${value}' BEFORE 'other';`,
      ),
    );
  });

  it('leaves the enum in the order of the contracts tuple', () => {
    expect(NOTICE_SOURCES).toEqual(['worldbank', 'adb', 'ebrd', 'aiib', ...MIRROR_ONLY, 'other']);
  });
});
