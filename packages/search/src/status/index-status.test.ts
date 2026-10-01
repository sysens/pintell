import { describe, expect, it } from 'vitest';

import { flat, mockDb } from '../__fixtures__/sql.js';
import {
  archiveTotalsQueries,
  chunkTotalsQuery,
  recentFailuresQuery,
  sourceSummaryQuery,
} from './index-status.js';

describe('index status queries', () => {
  it('counts rows and vectors in the one table that holds both', () => {
    expect(flat(chunkTotalsQuery(mockDb).toSQL().sql)).toBe(
      'select count(*), count("embedding") from "chunks"',
    );
  });

  // A single-table select list prints its columns unqualified; there is one table to mean.
  it('counts stale chunks by model or pipeline mismatch, and indexed sources only when current', () => {
    const query = sourceSummaryQuery(mockDb, {
      embedModel: 'gemini-embedding-001',
      pipelineVersion: 1,
    }).toSQL();
    const sql = flat(query.sql).replaceAll('"indexed_sources".', '');
    expect(sql).toContain(
      `coalesce(sum("chunk_count") filter (where "status" = 'indexed' and ("pipeline_version" <> $1 or "embed_model" is distinct from $2)), 0)`,
    );
    expect(sql).toContain(
      `count(*) filter (where "kind" <> 'document' and "status" <> 'failed' and "pipeline_version" = $3 and ("status" = 'empty' or "embed_model" = $4))`,
    );
    expect(sql).toContain(`count(*) filter (where "kind" = 'document' and "status" <> 'failed'`);
    expect(sql).toContain('max("indexed_at") from "indexed_sources"');
    expect(query.params).toEqual([
      1,
      'gemini-embedding-001',
      1,
      'gemini-embedding-001',
      1,
      'gemini-embedding-001',
    ]);
  });

  it('counts only sources worth indexing as the archive', () => {
    const totals = archiveTotalsQueries(mockDb);
    expect(flat(totals.notices.toSQL().sql)).toContain(
      `where coalesce("notices"."body_html", '') <> ''`,
    );
    expect(flat(totals.documents.toSQL().sql)).toContain(
      'where octet_length("document_texts"."text") > 0',
    );
  });

  it('lists the newest failures with their errors', () => {
    const query = recentFailuresQuery(mockDb, 20).toSQL();
    expect(flat(query.sql)).toContain(
      'where "indexed_sources"."status" = $1 order by "indexed_sources"."indexed_at" desc limit $2',
    );
    expect(query.params).toEqual(['failed', 20]);
  });
});
