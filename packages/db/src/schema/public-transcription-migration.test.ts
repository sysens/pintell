import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const MIGRATION = join(
  import.meta.dirname,
  '..',
  '..',
  'migrations',
  '0034_public_transcription.sql',
);

describe('migration 0034: transcription paid from the public books', () => {
  it('only adds the feature, rewriting no row and using it nowhere in the same transaction', () => {
    const statements = readFileSync(MIGRATION, 'utf8')
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter((statement) => statement !== '');
    // The migrator applies every pending file in one transaction, where a value
    // just added to an enum cannot be used yet: the file holds nothing else.
    expect(statements).toEqual([
      `ALTER TYPE "public"."ai_feature" ADD VALUE 'public_transcription' BEFORE 'chat';`,
    ]);
  });
});
