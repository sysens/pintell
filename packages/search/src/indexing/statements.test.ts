import { describe, expect, it } from 'vitest';

import { flat, mockDb, render, testVector } from '../__fixtures__/sql.js';
import { pendingDocumentsQuery, pendingNoticesQuery } from './pending.js';
import {
  awardFlagUpdate,
  classificationUpdate,
  deleteChunksFrom,
  isWinnerName,
  noticePayloadQuery,
  recordSource,
  upsertChunks,
  winnerNamed,
} from './statements.js';

const DOCUMENT = '6f1c1f1e-6b3a-5a2c-9a70-2f0e51f4a1d2';

describe('deleteChunksFrom', () => {
  it('removes a notice body’s rows from the new chunk count on, and none of its documents’', () => {
    const query = deleteChunksFrom(mockDb, { kind: 'notice', noticeId: 'OP1' }, 3).toSQL();
    expect(flat(query.sql)).toBe(
      'delete from "chunks" where ("chunks"."notice_id" = $1 and "chunks"."document_id" is null and "chunks"."ordinal" >= $2) returning "id"',
    );
    expect(query.params).toEqual(['OP1', 3]);
  });

  it('removes a document’s rows by document, whichever notice they are filed under', () => {
    const query = deleteChunksFrom(
      mockDb,
      { kind: 'document', documentId: DOCUMENT, noticeId: 'OP1' },
      0,
    ).toSQL();
    expect(flat(query.sql)).toBe(
      'delete from "chunks" where ("chunks"."document_id" = $1 and "chunks"."ordinal" >= $2) returning "id"',
    );
    expect(query.params).toEqual([DOCUMENT, 0]);
  });
});

describe('upsertChunks', () => {
  it('overwrites rows under their deterministic ids', () => {
    const query = upsertChunks(mockDb, [
      {
        id: '0b0f8a3e-4b7e-5c1d-8f00-9d1a2b3c4d5e',
        sourceType: 'notice',
        noticeId: 'OP1',
        documentId: null,
        ordinal: 0,
        charStart: 0,
        charEnd: 10,
        text: 'Passage 0.',
        embedding: testVector(),
      },
    ]).toSQL();
    const sql = flat(query.sql);
    expect(sql).toContain('on conflict ("id") do update set');
    expect(sql).toContain('"embedding" = excluded."embedding"');
    expect(sql).toContain('"text" = excluded."text"');
    expect(sql).not.toContain('"search_vector"');
  });
});

describe('recordSource', () => {
  it('upserts the bookkeeping row by source key', () => {
    const query = recordSource(mockDb, {
      sourceKey: 'notice:OP1',
      kind: 'notice',
      noticeId: 'OP1',
      contentHash: 'abc',
      status: 'failed',
      pipelineVersion: 1,
      error: 'failed: 503',
    }).toSQL();
    const sql = flat(query.sql);
    expect(sql).toContain('on conflict ("source_key") do update set');
    expect(sql).toContain('"error" = excluded."error"');
    expect(sql).toContain('"indexed_at" = excluded."indexed_at"');
  });
});

describe('payload stamping', () => {
  it('reads a notice’s classification and its winner through a join, never an ambiguous correlation', () => {
    const sql = flat(noticePayloadQuery(mockDb, 'OP1').toSQL().sql);
    expect(sql).toContain(
      'select "notices"."category", "notices"."subcategory", "contract_awards"."supplier_name" from "notices" left join "contract_awards" on "contract_awards"."notice_id" = "notices"."id"',
    );
  });

  it('agrees with SQL on what counts as a named winner', () => {
    expect(isWinnerName('ELITE STROY DESIGN')).toBe(true);
    expect(isWinnerName(' \n ')).toBe(false);
    expect(isWinnerName(null)).toBe(false);
    expect(render(winnerNamed()).sql).toBe(`"contract_awards"."supplier_name" ~ '\\S'`);
  });

  it('rewrites only public chunks whose award flag actually changes', () => {
    const query = awardFlagUpdate(mockDb, ['OP1', 'OP2']).toSQL();
    const sql = flat(query.sql);
    expect(sql).toMatch(
      /^update "chunks" set "is_award" = exists \(select 1 from "contract_awards" where "contract_awards"\."notice_id" = "chunks"\."notice_id" and /,
    );
    expect(sql).toContain('"chunks"."notice_id" in ($1, $2)');
    expect(sql).toContain('"chunks"."owner_organization_id" is null');
    expect(sql).toContain('"chunks"."is_award" is distinct from exists (select 1');
    expect(query.params).toEqual(['OP1', 'OP2']);
  });

  it('copies a reclassification onto chunks without touching unchanged rows', () => {
    const sql = flat(classificationUpdate(mockDb, ['OP1']).toSQL().sql);
    expect(sql).toContain(
      'set "category" = "notices"."category", "subcategory" = "notices"."subcategory" from "notices"',
    );
    expect(sql).toContain('"notices"."id" = "chunks"."notice_id"');
    expect(sql).toContain(
      '("chunks"."category", "chunks"."subcategory") is distinct from ("notices"."category", "notices"."subcategory")',
    );
  });
});

describe('pending sources', () => {
  const options = { embedModel: 'gemini-embedding-001', limit: 200 };

  it('lists notices with a body whose bookkeeping is missing, failed, stale or older than the notice', () => {
    const query = pendingNoticesQuery(mockDb, options).toSQL();
    const sql = flat(query.sql);
    expect(sql).toContain(
      `left join "indexed_sources" on "indexed_sources"."source_key" = 'notice:' || "notices"."id"`,
    );
    expect(sql).toContain('"indexed_sources"."source_key" is null');
    expect(sql).toContain(`"indexed_sources"."status" = $`);
    expect(sql).toContain('"indexed_sources"."pipeline_version" <> $');
    expect(sql).toContain('"indexed_sources"."embed_model" is distinct from $');
    expect(sql).toContain('"indexed_sources"."indexed_at" < "notices"."updated_at"');
    expect(sql).toContain('order by "indexed_sources"."source_key" is null desc');
    expect(query.params).toEqual(expect.arrayContaining(['failed', 'gemini-embedding-001', 200]));
  });

  it('lists documents with text, including private uploads', () => {
    const sql = flat(pendingDocumentsQuery(mockDb, options).toSQL().sql);
    expect(sql).toContain(`'document:' || "document_texts"."document_id"::text`);
    expect(sql).toContain('octet_length("document_texts"."text") > 0');
    expect(sql).toContain('"indexed_sources"."indexed_at" < "document_texts"."extracted_at"');
    expect(sql).not.toContain('owner_organization_id');
  });

  it('rejects a limit that is not a positive integer', () => {
    expect(() => pendingNoticesQuery(mockDb, { ...options, limit: 0 })).toThrow(RangeError);
  });
});
