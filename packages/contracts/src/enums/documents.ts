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

/** Statuses worth another attempt (borrowers often open a folder days after publishing). */
export const RETRYABLE_DOCUMENT_STATUSES = ['pending', 'access_denied', 'unreachable'] as const;

/** File formats the extractors understand; `doc` and `xls` are the pre-2007 Office binaries. */
export const DOCUMENT_FORMATS = ['pdf', 'docx', 'xlsx', 'doc', 'xls', 'html', 'text'] as const;
export const documentFormatSchema = z.enum(DOCUMENT_FORMATS);
export type DocumentFormat = z.infer<typeof documentFormatSchema>;
