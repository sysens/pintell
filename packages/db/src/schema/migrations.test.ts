import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { jsonObjectSchema } from '@pintell/contracts';
import { generateDrizzleJson } from 'drizzle-kit/api';
import { describe, expect, it } from 'vitest';

import * as schema from './index.js';

const MIGRATIONS = join(import.meta.dirname, '..', '..', 'migrations');
const BREAKPOINT = '--> statement-breakpoint';

interface GeneratedSnapshot {
  tables: object;
  enums: object;
}

// drizzle-kit's declarations type this result through `zod`, which drizzle-kit
// does not declare as a dependency, so under isolated installs the type does
// not resolve. The two fields this test compares are stated here instead.
const generateSnapshot: (
  imports: Record<string, object | number>,
  prevId: undefined,
  schemaFilters: undefined,
  casing: 'snake_case',
) => GeneratedSnapshot = generateDrizzleJson;

function read(file: string): string {
  return readFileSync(join(MIGRATIONS, file), 'utf8');
}

/** Migration tags in the order the migrator applies them (meta/_journal.json). */
function journalTags(): string[] {
  const journal = read(join('meta', '_journal.json'));
  return [...journal.matchAll(/"tag":\s*"([^"]+)"/g)].map((match) => match[1] ?? '');
}

function statements(file: string): string[] {
  return read(file)
    .split(BREAKPOINT)
    .map((statement) =>
      statement
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((statement) => statement !== '');
}

function createTable(sql: string, table: string): string {
  const start = sql.indexOf(`CREATE TABLE "${table}" (`);
  expect(start, `CREATE TABLE "${table}"`).toBeGreaterThanOrEqual(0);
  return sql.slice(start, sql.indexOf('\n);', start));
}

describe('migrations', () => {
  const tags = journalTags();
  const initial = read('0001_initial.sql');

  it('applies extensions, then the schema, then later migrations in journal order', () => {
    expect(tags).toEqual([
      '0000_extensions',
      '0001_initial',
      '0002_expert_type_depth',
      '0003_bid_reference_trgm',
      '0004_award_bidder_name_trgm',
      '0005_console_parity',
      '0006_token_reservations',
      '0007_opportunity_model',
      '0008_source_logos',
      '0009_extracted_evaluation',
      '0010_legacy_office_formats',
      '0011_notice_content_changed_at',
      '0012_manual_notices',
      '0013_familiar_wind_dancer',
      '0014_compliance_criteria',
      '0015_ai_calls',
      '0016_analysis_requests',
      '0017_evidence_documents',
      '0018_tender_rules',
      '0019_jv_partners',
      '0020_sanctions',
      '0021_similarity',
      '0022_public_spend_holds',
      '0023_ifi_mirror',
      '0024_position_profile',
      '0025_expert_searches',
      '0026_ifi_extended_sources',
      '0027_scan_transcription',
      '0028_row_scan_check',
      '0029_expert_search_evidence',
    ]);
    const files = readdirSync(MIGRATIONS).filter((file) => file.endsWith('.sql'));
    expect(files.sort()).toEqual(tags.map((tag) => `${tag}.sql`));
  });

  it('creates every extension before anything else, one statement per breakpoint', () => {
    expect(statements('0000_extensions.sql')).toEqual([
      'CREATE EXTENSION IF NOT EXISTS vector;',
      'CREATE EXTENSION IF NOT EXISTS pg_trgm;',
      'CREATE EXTENSION IF NOT EXISTS unaccent;',
    ]);
    expect(initial).not.toMatch(/CREATE EXTENSION/i);
  });

  it('stores search_vector as a generated column with the weighted notice expression', () => {
    const notices = createTable(initial, 'notices');
    expect(notices).toMatch(
      /"search_vector" "tsvector" GENERATED ALWAYS AS \(setweight\(to_tsvector\('english', coalesce\("notices"\."title", ''\)\), 'A'\) \|\| .*'B'\) \|\| setweight\(to_tsvector\('english', coalesce\("notices"\."body_html", ''\)\), 'C'\)\) STORED/,
    );
    expect(createTable(initial, 'chunks')).toMatch(
      /"search_vector" "tsvector" GENERATED ALWAYS AS \(to_tsvector\('english', "chunks"\."text"\)\) STORED/,
    );
  });

  it('declares 768-dimension vectors with HNSW cosine indexes', () => {
    expect(createTable(initial, 'chunks')).toContain('"embedding" vector(768)');
    expect(createTable(initial, 'answer_cache')).toContain('"embedding" vector(768) NOT NULL');
    expect(initial).toContain(
      'CREATE INDEX "chunks_embedding_hnsw_idx" ON "chunks" USING hnsw ("embedding" vector_cosine_ops) WITH (m=16,ef_construction=64);',
    );
    expect(initial).toMatch(
      /CREATE INDEX "chunks_award_embedding_hnsw_idx" ON "chunks" USING hnsw .* WHERE "chunks"\."is_award";/,
    );
    expect(initial).toContain(
      'CREATE INDEX "answer_cache_embedding_hnsw_idx" ON "answer_cache" USING hnsw',
    );
  });

  it('builds the partial and expression indexes the read paths rely on', () => {
    expect(initial).toContain(
      `ON "notices" USING btree ("deadline_at") WHERE "notices"."notice_type" in ('Request for Expression of Interest', 'Invitation for Bids');`,
    );
    expect(initial).toContain('ON "notices" USING btree (upper("country"));');
    expect(initial).toContain('ON "notices" USING gin ("title" gin_trgm_ops);');
    expect(initial).toContain(
      `WHERE "documents"."origin" = 'mirrored' and "documents"."status" in ('pending', 'access_denied', 'unreachable');`,
    );
    // DESC keys must be NULLS FIRST to serve a plain ORDER BY … DESC.
    expect(initial).toContain('ON "audit_log" USING btree ("created_at" DESC NULLS FIRST);');
  });

  it('enforces the two-level taxonomy with a trigger', () => {
    const trigger = statements('0002_expert_type_depth.sql');
    expect(trigger).toHaveLength(2);
    expect(trigger[0]).toMatch(/^CREATE FUNCTION expert_types_enforce_two_levels\(\)/);
    expect(trigger[1]).toMatch(/BEFORE INSERT OR UPDATE OF slug, parent_slug ON expert_types/);
  });

  it('adds the console parity columns as nullable or defaulted, so no row is rewritten', () => {
    const added = statements('0005_console_parity.sql');
    expect(added).toHaveLength(5);
    for (const statement of added) {
      expect(statement).toMatch(/^ALTER TABLE "[a-z_]+" ADD COLUMN "[a-z_]+" /);
      if (statement.includes('NOT NULL')) {
        expect(statement).toContain(' DEFAULT ');
      }
    }
    expect(added).toContain(
      'ALTER TABLE "requirement_keys" ADD COLUMN "active" boolean DEFAULT true NOT NULL;',
    );
  });

  it('itemises token holds in a new table, touching no existing row', () => {
    const created = statements('0006_token_reservations.sql');
    expect(created.every((statement) => !statement.startsWith('ALTER TABLE "token_usage"'))).toBe(
      true,
    );
    const table = createTable(read('0006_token_reservations.sql'), 'token_reservations');
    expect(table).toContain('CHECK ("token_reservations"."tokens" > 0)');
    expect(created).toContain(
      'CREATE INDEX "token_reservations_created_idx" ON "token_reservations" USING btree ("created_at");',
    );
    expect(created.some((statement) => statement.includes('ON DELETE cascade'))).toBe(true);
  });

  it('adds the opportunity model without rewriting a row or using a value it adds', () => {
    const added = statements('0007_opportunity_model.sql');
    for (const statement of added.filter((line) => line.includes('ADD COLUMN'))) {
      if (statement.includes('NOT NULL')) {
        expect(statement).toContain(' DEFAULT ');
      }
    }
    // One transaction applies every pending migration, and PostgreSQL refuses
    // a value added by ALTER TYPE as a literal before that transaction commits.
    const newValues = added.flatMap(
      (statement) => /ADD VALUE '([a-z_]+)'/.exec(statement)?.slice(1, 2) ?? [],
    );
    expect(newValues).toEqual([
      'notice',
      'rfp_section',
      'proposal_template',
      'reference_link',
      'captured',
    ]);
    for (const statement of added.filter((line) => !line.startsWith('ALTER TYPE'))) {
      for (const value of newValues) {
        expect(statement).not.toMatch(new RegExp(`"(kind|origin)" [<>=]+ '${value}'`));
      }
    }
    expect(added).toContain(
      'CREATE INDEX "notices_sectors_gin_idx" ON "notices" USING gin ("sectors");',
    );
  });

  it('keeps each bank logo as one checked row, and nothing else', () => {
    const [created, ...rest] = statements('0008_source_logos.sql');
    expect(rest).toEqual([]);
    expect(created).toContain('"source" "notice_source" PRIMARY KEY NOT NULL');
    expect(created).toContain('CHECK ("source_logos"."located" in (\'page\', \'fallback\'))');
  });

  it('adds the extracted evaluation fields as nullable columns, rewriting no row', () => {
    const added = statements('0009_extracted_evaluation.sql');
    for (const statement of added.filter((line) => line.includes('ADD COLUMN'))) {
      expect(statement).not.toContain('NOT NULL');
    }
    expect(added.filter((line) => line.startsWith('CREATE TYPE'))).toHaveLength(2);
  });

  it('adds the legacy Office formats and nothing that would use them in the same transaction', () => {
    expect(statements('0010_legacy_office_formats.sql')).toEqual([
      'ALTER TYPE "public"."document_format" ADD VALUE \'doc\' BEFORE \'html\';',
      'ALTER TYPE "public"."document_format" ADD VALUE \'xls\' BEFORE \'html\';',
    ]);
  });

  it('dates content changes from the first write, backfilled before the index is built', () => {
    expect(statements('0011_notice_content_changed_at.sql')).toEqual([
      'ALTER TABLE "notices" ADD COLUMN "content_changed_at" timestamp with time zone DEFAULT now() NOT NULL;',
      'UPDATE "notices" SET "content_changed_at" = "created_at";',
      'CREATE INDEX "notices_content_changed_at_idx" ON "notices" USING btree ("content_changed_at");',
    ]);
  });

  it('adds manual notices without rewriting a row or using the funder value it adds', () => {
    const added = statements('0012_manual_notices.sql');
    expect(added).toContain(`ALTER TYPE "public"."notice_source" ADD VALUE 'other';`);
    expect(added).toContain(
      `ALTER TABLE "notices" ADD COLUMN "provenance" "notice_provenance" DEFAULT 'feed' NOT NULL;`,
    );
    for (const statement of added.filter((line) => !line.startsWith('ALTER TYPE'))) {
      // `other` joins notice_source in this transaction: it may only be compared as text.
      expect(statement).not.toMatch(/"source" = 'other'/);
    }
    expect(added.some((line) => line.includes(`"source"::text = 'other'`))).toBe(true);
  });

  it('moves declarations to criterion identities, backfilling before anything is required', () => {
    const added = statements('0014_compliance_criteria.sql');
    const at = (text: string): number => added.findIndex((line) => line.startsWith(text));
    // Every NOT NULL added to an existing table is filled first.
    expect(at('UPDATE "requirements" SET "criterion_id"')).toBeLessThan(
      at('ALTER TABLE "requirements" ALTER COLUMN "criterion_id" SET NOT NULL'),
    );
    expect(at('UPDATE "declarations" SET "notice_id"')).toBeLessThan(
      at('ALTER TABLE "declarations" ALTER COLUMN "criterion_id" SET NOT NULL'),
    );
    expect(at('ALTER TABLE "declarations" ADD COLUMN "criterion_id"')).toBeLessThan(
      at(
        'ALTER TABLE "declarations" ADD CONSTRAINT "declarations_organization_id_criterion_id_pk"',
      ),
    );
    // A re-read deletes requirement rows; it must never take an answer with it.
    expect(
      added.some((line) => line.includes('ON DELETE set null') && line.includes('requirement_id')),
    ).toBe(true);
    expect(added.some((line) => line.includes('"requirements"("id") ON DELETE cascade'))).toBe(
      false,
    );
    // `degraded` and `value_mismatch` join their types in this transaction: never used as literals.
    for (const statement of added.filter((line) => !line.startsWith('ALTER TYPE'))) {
      expect(statement).not.toMatch(/'degraded'|'value_mismatch'/);
    }
  });

  it('adds the IFI mirror beside the mirrored tables, rewriting no row', () => {
    const added = statements('0023_ifi_mirror.sql');
    // Nullable columns only: adding them touches no existing row.
    expect(added).toContain('ALTER TABLE "documents" ADD COLUMN "ifi_id" uuid;');
    expect(added).toContain(
      'ALTER TABLE "notices" ADD COLUMN "upstream_deleted_at" timestamp with time zone;',
    );
    expect(added.some((line) => line.startsWith('UPDATE') || line.startsWith('DELETE'))).toBe(
      false,
    );
    expect(added.some((line) => line.includes('ON DELETE cascade'))).toBe(false);
  });

  it('has no schema change left ungenerated', () => {
    const latestTag = tags.at(-1) ?? '';
    const snapshotFile = join('meta', `${latestTag.slice(0, 4)}_snapshot.json`);
    const snapshot = jsonObjectSchema.parse(JSON.parse(read(snapshotFile)));
    const current = generateSnapshot(schema, undefined, undefined, 'snake_case');
    expect(current.tables).toEqual(snapshot.tables);
    expect(current.enums).toEqual(snapshot.enums);
  });
});
