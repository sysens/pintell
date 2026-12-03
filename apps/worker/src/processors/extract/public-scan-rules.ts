import { MAX_DOCUMENTS_PER_NOTICE } from '@pintell/ai/extraction';
import { TRANSCRIPTION_LIMITS } from '@pintell/ai/transcription';
import {
  type DocumentFormat,
  type DocumentKind,
  type DocumentStatus,
  TRANSCRIPTION_QUEUED_PREFIX,
} from '@pintell/contracts';
import {
  complianceDocumentRank,
  type ComplianceDocumentRules,
  documentRoles,
  languageCopy,
  namesQualificationCriteria,
  readingOrder,
} from '@pintell/domain/compliance';

import { isUsableDocument } from './extraction-store.js';

/**
 * Which public scans the extraction sweep has transcribed, and when. Pure:
 * the sweep (`PublicScanSweep`) reads the rows, these rules decide, and the
 * transcription (`PublicScanTranscription`) writes the outcome back into the
 * same columns a scan's row already has, so no state of its own is kept.
 */

/** How long a failure that cost nothing waits before the sweep queues the scan again. */
export const PUBLIC_SCAN_RETRY_MS = 6 * 60 * 60 * 1000;
/** A queued mark this old belongs to a job that was lost; the sweep queues the scan again. */
export const PUBLIC_SCAN_LOST_MS = 6 * 60 * 60 * 1000;
/** Scans queued for transcription per sweep at most, and mirrored files asked for. */
export const PUBLIC_SCANS_PER_SWEEP = 10;
export const PUBLIC_SCAN_COPIES_PER_SWEEP = 5;
/**
 * What a page is counted as before it is read, to rank a scan against the
 * texts beside it. Measured on the first eight public scans transcribed in
 * production (2026-12-01): 1,834 characters a page over all their pages, a
 * median of 2,516 a document. Set below the median: a scan ranked too high
 * is transcribed, then falls behind the texts it was ranked over and lets
 * one more scan in.
 */
export const CHARS_PER_SCANNED_PAGE = 2_000;
/** What every transcription failure's `last_error` holds between its reason and detail. */
export const TRANSCRIPTION_FAILURE_INFIX = ': transcription: ';

/** A document a notice links, as the sweep weighs it. */
export interface LinkedFile {
  readonly id: string;
  readonly kind: DocumentKind;
  readonly status: DocumentStatus;
  readonly textChars: number;
  readonly format: DocumentFormat | null;
  readonly hasTextLayer: boolean | null;
  readonly pageCount: number | null;
  /** The bytes are in Pintell's bucket. */
  readonly stored: boolean;
  /** The aggregator holds the bytes (`mirror-document-bytes` can copy them). */
  readonly mirrored: boolean;
  readonly lastError: string | null;
  readonly lastAttemptAt: Date | null;
  /** Its title and file name: one naming the qualification criteria is read first. */
  readonly names?: readonly (string | null)[];
  readonly nextAttemptAt: Date | null;
}

/**
 * - `readable`: a text the reading takes as it is.
 * - `due`: a scan to queue now: never tried, its retry time come, or its
 *   queued mark lost.
 * - `waiting`: a scan queued, being transcribed, or waiting for its retry.
 * - `none`: anything else, a scan whose transcription failed for good included.
 */
export type FileState = 'readable' | 'due' | 'waiting' | 'none';

/** A public scan of any length: a long one is read as far as a text goes (`splitScan`). */
function isScan(file: LinkedFile): boolean {
  return (
    file.status === 'no_text' &&
    file.format === 'pdf' &&
    file.hasTextLayer === false &&
    file.pageCount !== null &&
    file.pageCount >= 1
  );
}

/** The pages of a scan that would be read: a long one only up to the limit. */
function pagesRead(file: LinkedFile): number {
  return Math.min(file.pageCount ?? 0, TRANSCRIPTION_LIMITS.maxDocumentPages);
}

export function fileState(file: LinkedFile, now: Date): FileState {
  if (isUsableDocument(file)) {
    return 'readable';
  }
  if (!isScan(file) || (!file.stored && !file.mirrored)) {
    return 'none';
  }
  const error = file.lastError ?? '';
  if (error.startsWith(TRANSCRIPTION_QUEUED_PREFIX)) {
    const queuedAt = file.lastAttemptAt?.getTime() ?? 0;
    return now.getTime() - queuedAt >= PUBLIC_SCAN_LOST_MS ? 'due' : 'waiting';
  }
  if (error.includes(TRANSCRIPTION_FAILURE_INFIX)) {
    if (file.nextAttemptAt === null) {
      return 'none';
    }
    return file.nextAttemptAt.getTime() <= now.getTime() ? 'due' : 'waiting';
  }
  return 'due';
}

/** An open notice of the reading scope and the documents it links. */
export interface ScopeNotice {
  readonly noticeId: string;
  readonly deadlineAt: Date | null;
  readonly files: readonly LinkedFile[];
}

export interface ScanChoice {
  readonly documentId: string;
  readonly pages: number;
  /** Bytes in the bucket: transcribe now. Otherwise copy them from the aggregator first. */
  readonly stored: boolean;
}

/**
 * The scans a notice's reading would take if they had their text: ranked as
 * L3 ranks documents (`readingOrder`: the qualification criteria first, then
 * kind, then length), a scan
 * counted at `CHARS_PER_SCANNED_PAGE` a page against the texts already
 * readable and the scans already on their way, at most
 * `MAX_DOCUMENTS_PER_NOTICE` of them besides the qualification criteria. A scan the reading would leave out,
 * a drawing set behind three readable Terms of Reference, is never paid for.
 */
export function scansWorthReading(
  files: readonly LinkedFile[],
  now: Date,
  rules: ComplianceDocumentRules,
): LinkedFile[] {
  const ranked = files.flatMap((file) => {
    const state = fileState(file, now);
    const rank = complianceDocumentRank(file.kind, rules);
    if (state === 'none' || rank === null) {
      return [];
    }
    const size = state === 'readable' ? file.textChars : pagesRead(file) * CHARS_PER_SCANNED_PAGE;
    const qualificationCriteria = namesQualificationCriteria(file.names ?? []);
    const copy = languageCopy(file.names ?? []);
    const roles = documentRoles(file.names ?? []);
    return [{ file, state, id: file.id, rank, size, qualificationCriteria, copy, ...roles }];
  });
  return readingOrder(ranked, MAX_DOCUMENTS_PER_NOTICE)
    .selected.filter((entry) => entry.state === 'due')
    .map((entry) => entry.file);
}

/**
 * What one sweep queues: the soonest deadline first, each scan once however
 * many notices link it, at most `limit` transcriptions and `copies` requests
 * for a mirrored file's bytes.
 */
export function scansToQueue(
  notices: readonly ScopeNotice[],
  now: Date,
  rules: ComplianceDocumentRules,
  limits: { readonly transcriptions: number; readonly copies: number },
): ScanChoice[] {
  const ordered = [...notices].sort(
    (a, b) =>
      (a.deadlineAt?.getTime() ?? Infinity) - (b.deadlineAt?.getTime() ?? Infinity) ||
      a.noticeId.localeCompare(b.noticeId),
  );
  const chosen = new Map<string, ScanChoice>();
  let transcriptions = 0;
  let copies = 0;
  for (const notice of ordered) {
    for (const file of scansWorthReading(notice.files, now, rules)) {
      if (chosen.has(file.id)) {
        continue;
      }
      if (file.stored ? transcriptions >= limits.transcriptions : copies >= limits.copies) {
        continue;
      }
      chosen.set(file.id, { documentId: file.id, pages: file.pageCount ?? 0, stored: file.stored });
      if (file.stored) {
        transcriptions += 1;
      } else {
        copies += 1;
      }
    }
  }
  return [...chosen.values()];
}
