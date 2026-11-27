import { sql } from 'drizzle-orm';
import { type AnyPgColumn, index, text, uuid } from 'drizzle-orm/pg-core';

import { organizations } from './accounts.js';
import { createdAt } from './columns.js';
import { extractionRuns } from './compliance-runs.js';
import { documents } from './documents.js';
import { extractionLayerEnum, groundingEnum, scanCheckEnum } from './enums.js';
import { notices } from './tenders.js';

// Shared column and index builders for extracted rows. Deliberately not
// re-exported from the schema index: they are construction helpers, not tables.

/**
 * Columns every extracted row carries. Nothing reaches a vendor without a
 * verbatim quote found in its source; a row whose quote was not found is kept
 * and marked `not_found` so the hallucination rate stays measurable.
 */
export function extractionProvenance() {
  return {
    noticeId: text()
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    runId: uuid().references(() => extractionRuns.id, { onDelete: 'set null' }),
    // Non-null: extracted from a private upload and visible to that
    // organization only.
    ownerOrganizationId: text().references(() => organizations.id, { onDelete: 'cascade' }),
    layer: extractionLayerEnum().notNull(),
    // Copied from the source, never paraphrased or translated.
    evidenceQuote: text().notNull(),
    // Null: the quote comes from the notice body.
    sourceDocumentId: uuid().references(() => documents.id, { onDelete: 'set null' }),
    grounding: groundingEnum().notNull().default('unchecked'),
    // For a quote read from a transcribed scan: whether a second reading of its
    // page gives the same words. Null for any other source, where the quote is
    // the document's own text.
    scanCheck: scanCheckEnum(),
    createdAt: createdAt(),
  };
}

interface ProvenanceColumns {
  runId: AnyPgColumn;
  ownerOrganizationId: AnyPgColumn;
  sourceDocumentId: AnyPgColumn;
}

/**
 * Indexes the provenance foreign keys need beside each table's own notice
 * index. They exist for the ON DELETE actions (and the owner filter): without
 * them deleting one run, one upload or one organization scans the whole table.
 */
export function provenanceIndexes(table: string, t: ProvenanceColumns) {
  return [
    index(`${table}_run_idx`).on(t.runId),
    index(`${table}_owner_idx`)
      .on(t.ownerOrganizationId)
      .where(sql`${t.ownerOrganizationId} is not null`),
    index(`${table}_source_document_idx`)
      .on(t.sourceDocumentId)
      .where(sql`${t.sourceDocumentId} is not null`),
  ];
}
