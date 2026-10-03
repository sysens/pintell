import { type SQL, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';

import * as schema from '../schema/index.js';
import { documents, requirements } from '../schema/index.js';
import { qualified } from './qualified.js';

const db = drizzle.mock({ schema, casing: 'snake_case' });

/** A single-table select whose list counts the document's requirements. */
function requirementCount(outer: SQL | typeof documents.id): string {
  return db
    .select({
      id: documents.id,
      requirements: sql`(select count(*) from ${requirements} where ${requirements.sourceDocumentId} = ${outer})`,
    })
    .from(documents)
    .toSQL().sql;
}

describe('qualified', () => {
  it('keeps the outer row qualified where a bare column binds to the inner table', () => {
    // The trap: printed as `"id"`, which Postgres reads as requirements.id.
    expect(requirementCount(documents.id)).toContain('"source_document_id" = "id")');
    expect(requirementCount(qualified(documents.id))).toContain(
      '"source_document_id" = "documents"."id")',
    );
  });

  it('uses the database name of a camel-cased column', () => {
    const { sql: text } = db
      .select({ owner: sql`(select 1 where ${qualified(documents.ownerOrganizationId)} is null)` })
      .from(documents)
      .toSQL();
    expect(text).toContain('"documents"."owner_organization_id" is null');
  });
});
