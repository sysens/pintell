import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const MIGRATION = join(import.meta.dirname, '..', '..', 'migrations', '0035_tender_radar.sql');
const NEW_TABLES = [
  'notice_estimates',
  'notice_radars',
  'panel_cases',
  'project_isr_reports',
  'project_radars',
];

/** The migration's statements, one per breakpoint. */
function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

describe('migration 0035: the tender risk radar', () => {
  const added = statements();

  it('only creates the radar tables, so it is safe on a filled database', () => {
    expect(added.some((line) => /^(UPDATE|DELETE|DROP)\b/u.test(line))).toBe(false);
    const created = added.flatMap((line) => /^CREATE TABLE "(\w+)"/u.exec(line)?.[1] ?? []);
    expect(created.sort()).toEqual(NEW_TABLES);
    for (const line of added.filter((statement) => statement.startsWith('ALTER TABLE'))) {
      expect(NEW_TABLES.some((table) => line.startsWith(`ALTER TABLE "${table}"`))).toBe(true);
    }
  });

  it('removes a notice`s radar and estimate with the notice, and a report with its document', () => {
    const keys = added.filter((line) => line.includes('FOREIGN KEY')).join('\n');
    expect(keys).toContain(
      '"notice_radars_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade',
    );
    expect(keys).toContain(
      '"notice_estimates_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade',
    );
    expect(keys).toContain('REFERENCES "public"."project_documents"("id") ON DELETE cascade');
  });

  it('keeps project radars free of a project key: notices name projects not mirrored yet', () => {
    const table = added.find((line) => line.startsWith('CREATE TABLE "project_radars"'));
    expect(table).toContain('"project_id" text PRIMARY KEY NOT NULL');
    expect(added.join('\n')).not.toContain('"project_radars_project_id');
  });
});
