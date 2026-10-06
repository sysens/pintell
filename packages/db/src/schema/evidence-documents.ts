import { sql } from 'drizzle-orm';
import { check, date, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { organizations, users } from './accounts.js';
import { createdAt, timestamptz } from './columns.js';

/**
 * An organization's evidence document: the contract, completion certificate,
 * financial statement or registration certificate behind a profile fact
 * (M3 Notes §2). A fact is verified when the profile names one of these by id;
 * the file itself is in object storage at `evidence/<organizationId>/<id>`,
 * never read as tender text and never shown to another organization.
 */
export const evidenceDocuments = pgTable(
  'evidence_documents',
  {
    id: uuid().primaryKey().defaultRandom(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    // An `EVIDENCE_TYPES` code: contract, completion_certificate, financial_statement…
    evidenceType: text().notNull(),
    // What it proves, in the firm's words ("Samarkand WSS contract").
    label: text(),
    filename: text().notNull(),
    contentType: text().notNull(),
    sizeBytes: integer().notNull(),
    // `awaiting_upload` until the browser's PUT is verified, then `stored`.
    status: text().notNull().default('awaiting_upload'),
    issuedOn: date({ mode: 'string' }),
    uploadedByUserId: text().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    storedAt: timestamptz(),
  },
  (t) => [
    index('evidence_documents_organization_idx').on(t.organizationId, t.createdAt),
    check('evidence_documents_status', sql`${t.status} in ('awaiting_upload', 'stored')`),
    check('evidence_documents_size', sql`${t.sizeBytes} > 0`),
  ],
);
