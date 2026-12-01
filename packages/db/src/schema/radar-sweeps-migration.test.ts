import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const MIGRATION = join(import.meta.dirname, '..', '..', 'migrations', '0036_radar_sweeps.sql');

/** The migration's statements, one per breakpoint. */
function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '');
}

describe('migration 0036: the radar sweep log', () => {
  const added = statements();

  it('only creates the sweep table and its index, so it is safe on a filled database', () => {
    expect(added).toHaveLength(2);
    expect(added[0]).toMatch(/^CREATE TABLE "radar_sweeps"/u);
    expect(added[1]).toMatch(/^CREATE INDEX "radar_sweeps_started_idx" ON "radar_sweeps"/u);
  });

  it('records every sweep in full: no column may be left empty', () => {
    const table = added[0] ?? '';
    for (const column of ['"started_at"', '"queued"', '"panel_refreshed"']) {
      expect(table).toMatch(new RegExp(`${column} [a-z ]+ NOT NULL`, 'u'));
    }
  });
});
