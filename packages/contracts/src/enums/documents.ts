import { z } from 'zod';

/**
 * What a document is to the tender that links it.
 * - `notice`: the notice or expression-of-interest request itself, or a file attached to it.
 * - `rfp_section`: one section of a request for proposals (instructions, data sheet, contract form…).
 * - `proposal_template`: a form the bidder fills in and returns (submission letter, CV template).
 * - `reference_link`: a web page the tender cites (a policy, the project page); never fetched.
 */
export const DOCUMENT_KINDS = [
  'notice',
  'tor',
  'rfp_section',
  'proposal_template',
  'bidding',
  'project_doc',
  'esrs',
  'reference_link',
  'other',
] as const;
export const documentKindSchema = z.enum(DOCUMENT_KINDS);
export type DocumentKind = z.infer<typeof documentKindSchema>;

/** How specific a kind is: a link described once as the ToR stays the ToR. */
const DOCUMENT_KIND_SPECIFICITY: Readonly<Record<DocumentKind, number>> = {
  other: 0,
  reference_link: 0,
  project_doc: 1,
  notice: 1,
  bidding: 2,
  esrs: 2,
  rfp_section: 2,
  proposal_template: 2,
  tor: 3,
};

/**
 * The kind to keep when one document is registered twice (by two notices, or
 * by a notice and an operator): the more specific reading wins and never
 * regresses.
 */
export function moreSpecificKind(left: DocumentKind, right: DocumentKind): DocumentKind {
  return DOCUMENT_KIND_SPECIFICITY[right] > DOCUMENT_KIND_SPECIFICITY[left] ? right : left;
}

/**
 * `mirrored`: found through a public link and visible to every member.
 * `uploaded`: supplied by one organization and visible to that organization only.
 * `captured`: downloaded by a source adapter inside the bank's own session (a
 * file behind a signed form post); public like `mirrored`, but with no URL to
 * fetch again, so the stored bytes are the only copy.
 */
export const DOCUMENT_ORIGINS = ['mirrored', 'uploaded', 'captured'] as const;
export const documentOriginSchema = z.enum(DOCUMENT_ORIGINS);
export type DocumentOrigin = z.infer<typeof documentOriginSchema>;

/**
 * Fetch/parse lifecycle.
 * - `awaiting_upload`: a presigned upload was issued, bytes not confirmed yet.
 * - `access_denied`: the host answered with a sign-in wall or "request access" page.
 * - `no_text`: bytes stored but no text layer (a scan); OCR can revisit it later.
 * - `rejected`: refused before fetching (bad scheme, private address, too large).
 */
export const DOCUMENT_STATUSES = [
  'pending',
  'awaiting_upload',
  'fetched',
  'access_denied',
  'unreachable',
  'no_text',
  'rejected',
] as const;
export const documentStatusSchema = z.enum(DOCUMENT_STATUSES);
export type DocumentStatus = z.infer<typeof documentStatusSchema>;

/**
 * How `last_error` opens on a fetched archive left `no_text` because it could
 * not be opened (encrypted, damaged, or holding no document the pipeline
 * reads), so it is told apart from a scan. An archive that was opened stores
 * its documents as rows of their own.
 */
export const UNOPENED_ARCHIVE_PREFIX = 'archive: ';

/**
 * Why a stored file gave no text (`no_text`), as a reader is told:
 * - `scan`: a PDF without a text layer; OCR can read it later.
 * - `archive`: an archive that could not be opened (encrypted, damaged, no document inside).
 * - `unreadable`: a format no extractor reads, a damaged file, or too few words to use.
 */
export const NO_TEXT_REASONS = ['scan', 'archive', 'unreadable'] as const;
export const noTextReasonSchema = z.enum(NO_TEXT_REASONS);
export type NoTextReason = z.infer<typeof noTextReasonSchema>;

/** The reason a document row holds no text, from what the worker recorded; null unless `no_text`. */
export function noTextReason(document: {
  readonly status: DocumentStatus;
  readonly hasTextLayer: boolean | null;
  readonly lastError: string | null;
}): NoTextReason | null {
  if (document.status !== 'no_text') {
    return null;
  }
  if (document.lastError?.startsWith(UNOPENED_ARCHIVE_PREFIX) === true) {
    return 'archive';
  }
  return document.hasTextLayer === false ? 'scan' : 'unreadable';
}

/**
 * How `last_error` opens on a scan that is queued for transcription. The row
 * is `no_text` like any scan until its pages are transcribed; the prefix tells
 * the one being read from the one nobody will read.
 */
export const TRANSCRIPTION_QUEUED_PREFIX = 'transcription_queued: ';

/** Whether a stored scan is waiting for its transcription, or in it. */
export function awaitsTranscription(document: {
  readonly status: DocumentStatus;
  readonly lastError: string | null;
}): boolean {
  return (
    document.status === 'no_text' &&
    document.lastError?.startsWith(TRANSCRIPTION_QUEUED_PREFIX) === true
  );
}

/**
 * How `last_error` opens on a transcribed document some of whose pages were
 * not read (`transcription_gaps: pages 7, 19 of 36 not read`): the operator's
 * reading of what `document_texts.transcription` records. The document is
 * `fetched` and is read; the note says its text is incomplete.
 */
export const TRANSCRIPTION_GAPS_PREFIX = 'transcription_gaps: ';

/**
 * Where a document's text comes from (`document_texts.source`):
 * - `extracted`: the file's own text layer, read by a parser.
 * - `transcribed`: the pages of a scan, transcribed by the model. A quote
 *   "found in the document" is then found in that transcription, which a
 *   reader should be able to tell from the file's own words.
 */
export const TEXT_SOURCES = ['extracted', 'transcribed'] as const;
export const textSourceSchema = z.enum(TEXT_SOURCES);
export type TextSource = z.infer<typeof textSourceSchema>;

const pageNumberSchema = z.number().int().positive();
const tokenCountSchema = z.number().int().nonnegative();

/**
 * What a transcription was made with and what it left out, kept beside the
 * text it produced (`document_texts.transcription`): the record that lets an
 * operator say which model read a scan, what it cost and which pages are
 * missing from the text.
 */
export const textTranscriptionSchema = z.object({
  model: z.string(),
  promptVersion: z.string(),
  /** Pages of the scan. */
  pages: pageNumberSchema,
  /** Pages no answer gave, ascending; the text holds a line in the place of each. */
  missingPages: z.array(pageNumberSchema),
  /** Places inside the pages read that were marked unreadable instead of guessed. */
  illegibleMarks: tokenCountSchema,
  /** The whole prompt, cached or not, and the output, as the organization was charged. */
  inputTokens: tokenCountSchema,
  outputTokens: tokenCountSchema,
  costUsd: z.number().nonnegative(),
  /**
   * Where each page's text stands in the stored text, as `[start, end)`
   * character offsets: what lets a quote be traced to the page it was read
   * from. Pages without text have no span. Absent on records made before
   * spans were kept.
   */
  pageSpans: z
    .array(z.object({ page: pageNumberSchema, start: tokenCountSchema, end: tokenCountSchema }))
    .optional(),
});
export type TextTranscription = z.infer<typeof textTranscriptionSchema>;
export type TextPageSpan = NonNullable<TextTranscription['pageSpans']>[number];

/**
 * What a second reading of the scan says about a quote taken from its
 * transcription. The exact-match check only proves a quote is in the
 * transcription; this says whether the page, read again on its own, gives the
 * same words:
 * - `confirmed`: the second reading of the quote's page holds the quote too.
 * - `differs`: it does not. One of the two readings misread the page, and
 *   which one cannot be told without looking at the scan.
 * - `unchecked`: the page was not read again (the quote spans two pages, the
 *   budget was spent, the second reading failed).
 */
export const SCAN_CHECKS = ['confirmed', 'differs', 'unchecked'] as const;
export const scanCheckSchema = z.enum(SCAN_CHECKS);
export type ScanCheck = z.infer<typeof scanCheckSchema>;

/** Statuses worth another attempt (borrowers often open a folder days after publishing). */
export const RETRYABLE_DOCUMENT_STATUSES = ['pending', 'access_denied', 'unreachable'] as const;

/** File formats the extractors understand; `doc` and `xls` are the pre-2007 Office binaries. */
export const DOCUMENT_FORMATS = ['pdf', 'docx', 'xlsx', 'doc', 'xls', 'html', 'text'] as const;
export const documentFormatSchema = z.enum(DOCUMENT_FORMATS);
export type DocumentFormat = z.infer<typeof documentFormatSchema>;
