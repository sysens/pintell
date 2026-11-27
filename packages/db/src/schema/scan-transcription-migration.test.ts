import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SCAN_CHECKS, TEXT_SOURCES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

const MIGRATION = join(
  import.meta.dirname,
  '..',
  '..',
  'migrations',
  '0027_scan_transcription.sql',
);

const ROW_MIGRATION = join(MIGRATION, '..', '0028_row_scan_check.sql');

/** A migration's statements, one per breakpoint. */
function statements(file: string = MIGRATION): string[] {
  return readFileSync(file, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

describe('migration 0027: where a text comes from', () => {
  const added = statements();

  it('marks every text already stored as extracted, rewriting no row', () => {
    const values = TEXT_SOURCES.map((source) => `'${source}'`).join(', ');
    expect(added).toContain(`CREATE TYPE "public"."document_text_source" AS ENUM(${values});`);
    // A constant default is stored in the catalogue, not in the rows.
    expect(added).toContain(
      `ALTER TABLE "document_texts" ADD COLUMN "source" "document_text_source" DEFAULT 'extracted' NOT NULL;`,
    );
    expect(added).toContain('ALTER TABLE "document_texts" ADD COLUMN "transcription" jsonb;');
    expect(added.some((line) => /^(UPDATE|DELETE|DROP)\b/u.test(line))).toBe(false);
  });

  it('lets a text be transcribed only with its record, and extracted only without one', () => {
    const check =
      added.find((line) => line.includes('document_texts_transcription_iff_transcribed')) ?? '';
    expect(check).toContain(`"source" = 'transcribed'`);
    expect(check).toContain('"transcription" is not null');
  });

  it('adds the transcription feature without using it in the transaction that adds it', () => {
    const feature = `ALTER TYPE "public"."ai_feature" ADD VALUE 'transcription' BEFORE 'chat';`;
    expect(added).toContain(feature);
    // The migrator applies every pending file in one transaction, where a value
    // just added to an enum cannot be used yet.
    for (const statement of added.filter((line) => line !== feature)) {
      expect(statement).not.toContain(`'transcription'`);
    }
  });
});

describe('migration 0028: what a second reading says of a quote', () => {
  const added = statements(ROW_MIGRATION);

  it('gives every extracted-row table a nullable verdict, rewriting no row', () => {
    const values = SCAN_CHECKS.map((check) => `'${check}'`).join(', ');
    expect(added).toContain(`CREATE TYPE "public"."scan_check" AS ENUM(${values});`);
    for (const table of [
      'requirements',
      'expert_positions',
      'evaluation_criteria',
      'required_documents',
    ]) {
      expect(added).toContain(`ALTER TABLE "${table}" ADD COLUMN "scan_check" "scan_check";`);
    }
    // Null is "not a scan": no default, no backfill, nothing else touched.
    expect(added).toHaveLength(5);
  });
});
