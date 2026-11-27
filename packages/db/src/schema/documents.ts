import { RETRYABLE_DOCUMENT_STATUSES, type TextTranscription } from '@pintell/contracts';
import { type SQL, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { organizations, users } from './accounts.js';
import { createdAt, descending, timestamptz, updatedAt } from './columns.js';
import {
  documentFormatEnum,
  documentKindEnum,
  documentOriginEnum,
  documentStatusEnum,
  documentTextSourceEnum,
} from './enums.js';
import { notices } from './tenders.js';

const RETRYABLE_STATUSES_SQL = sql.raw(
  `(${RETRYABLE_DOCUMENT_STATUSES.map((status) => `'${status}'`).join(', ')})`,
);

/**
 * A document a notice links to (mirrored), a source adapter downloaded inside
 * the bank's own session (captured), or an organization supplied (uploaded).
 * Mirrored links expire within months of a tender closing, so they are
 * harvested on day one; identity is the URL because one ToR is routinely
 * linked by several notices of the same project. A captured file has no URL
 * to fetch again; its identity is the source's own key for it.
 *
 * Bytes are content-addressed by `sha256` in object storage. An uploaded
 * document belongs to one organization and is never visible to another
 * (legacy leak Q13, rewrite decision R6).
 */
export const documents = pgTable(
  'documents',
  {
    id: uuid().primaryKey().defaultRandom(),
    url: text(),
    // SHA-256 of the normalised URL: URLs routinely exceed any sane key length.
    urlHash: text(),
    // A captured file's identity at its source (`adb:csrn:125631:<file title>`)
    // and the version the source states for it (its last-updated date), so an
    // unchanged file is not downloaded again.
    sourceKey: text(),
    sourceVersion: text(),
    // SHA-256 of the bytes, once fetched.
    sha256: text(),
    // The IFI Aggregator's id for this public document (docs/MIRROR.md). Rows
    // keep Pintell's own id; the mirror translates every feed reference
    // through this column. Null for uploads and for rows the feed never named.
    ifiId: uuid(),
    kind: documentKindEnum().notNull().default('other'),
    origin: documentOriginEnum().notNull(),
    ownerOrganizationId: text().references(() => organizations.id, { onDelete: 'cascade' }),
    uploadedByUserId: text().references(() => users.id, { onDelete: 'set null' }),

    status: documentStatusEnum().notNull().default('pending'),
    httpStatus: smallint(),
    contentType: text(),
    format: documentFormatEnum(),
    sizeBytes: bigint({ mode: 'number' }),
    storageKey: text(),
    filename: text(),
    title: text(),
    pageCount: integer(),
    // Null until fetched; false means a scan, which no parsing will read.
    hasTextLayer: boolean(),
    textChars: integer().notNull().default(0),

    // Retry bookkeeping. Nothing is written off: borrowers often open a folder
    // days after publishing it, which is exactly the window that matters.
    attempts: integer().notNull().default(0),
    lastAttemptAt: timestamptz(),
    nextAttemptAt: timestamptz(),
    lastError: text(),
    fetchedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // One mirrored row per public URL; an organization's upload-by-URL is its
    // own private row and must neither collide with nor reuse the public one.
    uniqueIndex('documents_mirrored_url_hash_key')
      .on(t.urlHash)
      .where(sql`${t.ownerOrganizationId} is null`),
    uniqueIndex('documents_uploaded_url_hash_key')
      .on(t.ownerOrganizationId, t.urlHash)
      .where(sql`${t.ownerOrganizationId} is not null`),
    // Only captured rows carry a source key; NULLs never collide.
    uniqueIndex('documents_source_key_key').on(t.sourceKey),
    // One local row per aggregator document; NULLs never collide.
    uniqueIndex('documents_ifi_id_key').on(t.ifiId),
    check('documents_ifi_id_public', sql`${t.ifiId} is null or ${t.ownerOrganizationId} is null`),
    // The harvest queue: mirrored rows still worth a request, never-tried rows
    // (no next_attempt_at yet) first, then retries by due time — read in index
    // order by `order by next_attempt_at nulls first` with the same predicate.
    // Uploads and captured files never enter it: there is nothing behind them
    // to re-fetch.
    index('documents_harvest_queue_idx')
      .on(t.nextAttemptAt.asc().nullsFirst())
      .where(sql`${t.origin} = 'mirrored' and ${t.status} in ${RETRYABLE_STATUSES_SQL}`),
    index('documents_sha256_idx').on(t.sha256),
    index('documents_owner_organization_idx').on(t.ownerOrganizationId),
    index('documents_created_at_idx').on(descending(t.createdAt)),
    check(
      'documents_owner_matches_origin',
      sql`(${t.origin} = 'uploaded') = (${t.ownerOrganizationId} is not null)`,
    ),
    check('documents_mirrored_has_url', sql`${t.origin} <> 'mirrored' or ${t.url} is not null`),
    check('documents_url_hash_with_url', sql`(${t.url} is null) = (${t.urlHash} is null)`),
    // Captured exactly when keyed by its source. Stated through the two older
    // origins: a value added to an enum cannot be used in the migration that
    // adds it, since the migrator applies every pending file in one transaction.
    check(
      'documents_source_key_iff_captured',
      sql`(${t.sourceKey} is null) = (${t.origin} in ('mirrored', 'uploaded'))`,
    ),
    check('documents_sha256_hex', sql`${t.sha256} is null or ${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check('documents_attempts_non_negative', sql`${t.attempts} >= 0`),
  ],
);

/**
 * Mirrored documents still worth a request, as the literal predicate the
 * harvest-queue partial index is built on (a bound parameter list would not
 * let a generic prepared plan use it). A reference link — a web page the
 * tender cites, such as a policy or the project page — is recorded for the
 * reader and never read, so it is left out; the extra condition still implies
 * the index predicate, so the index keeps serving the queue.
 */
export function isHarvestQueued(): SQL {
  return sql`${documents.origin} = 'mirrored' and ${documents.status} in ${RETRYABLE_STATUSES_SQL} and ${documents.kind} <> 'reference_link'`;
}

/** Which notice links which document, and how the borrower introduced the link. */
export const noticeDocuments = pgTable(
  'notice_documents',
  {
    noticeId: text()
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    documentId: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    kind: documentKindEnum().notNull().default('other'),
    // The sentence fragment that introduced the link in the notice body.
    linkText: text(),
    discoveredAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.noticeId, t.documentId] }),
    index('notice_documents_document_idx').on(t.documentId),
  ],
);

/**
 * A document's plain text, kept apart from `documents` so list queries never
 * load it. It is the text every quote is checked against, so the row also
 * says where it comes from: a parser read it out of the file (`extracted`),
 * or the model transcribed the pages of a scan (`transcribed`). What a match
 * against it proves differs, and nothing downstream should have to guess.
 */
export const documentTexts = pgTable(
  'document_texts',
  {
    documentId: uuid()
      .primaryKey()
      .references(() => documents.id, { onDelete: 'cascade' }),
    text: text().notNull(),
    // The extractor stopped at the text cap.
    truncated: boolean().notNull().default(false),
    source: documentTextSourceEnum().notNull().default('extracted'),
    // What a transcription was made with and which pages it left out.
    transcription: jsonb().$type<TextTranscription>(),
    extractedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    // A transcribed text carries its record; an extracted one has none to carry.
    check(
      'document_texts_transcription_iff_transcribed',
      sql`(${t.source} = 'transcribed') = (${t.transcription} is not null)`,
    ),
  ],
);

/**
 * What marks a text as a parser's. A write that replaces a document's text
 * with an extracted one sets these too, so a transcription it overwrites does
 * not leave its mark or its record behind.
 */
export const EXTRACTED_TEXT = { source: 'extracted', transcription: null } as const;

/**
 * One line of one PDF page and the rectangle it occupies — the index that lets
 * a requirement's verified quote be highlighted where it appears. A span
 * carries no meaning of its own: which lines match which quote is decided per
 * request by exact match, never stored.
 */
export const documentSpans = pgTable(
  'document_spans',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    documentId: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    // `p3_l12`: legible, because it travels to the DOM and a person debugging a
    // misplaced highlight can find the line by eye.
    spanId: text().notNull(),
    page: integer().notNull(),
    // Reading order across the whole document.
    ordinal: integer().notNull(),
    text: text().notNull(),
    // PDF points, origin at the top left (the browser's convention too).
    x0: real().notNull(),
    top: real().notNull(),
    x1: real().notNull(),
    bottom: real().notNull(),
    // Repeated per span so the client can scale a rectangle without a second shape.
    pageWidth: real().notNull(),
    pageHeight: real().notNull(),
  },
  (t) => [
    unique('document_spans_document_span_key').on(t.documentId, t.spanId),
    index('document_spans_document_page_idx').on(t.documentId, t.page),
    index('document_spans_document_ordinal_idx').on(t.documentId, t.ordinal),
    check('document_spans_page_positive', sql`${t.page} >= 1`),
  ],
);
