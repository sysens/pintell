import {
  type DocumentFormat,
  type DocumentStatus,
  TRANSCRIPTION_QUEUED_PREFIX,
} from '@pintell/contracts';
import { type ExtractionOutcome, MIN_USEFUL_CHARS, type PdfSpan } from '@pintell/documents/extract';
import {
  DEFAULT_RETRY_POLICY,
  type FetchOutcome,
  nextAttemptAt,
  type RetryPolicy,
  statusForOutcome,
} from '@pintell/documents/fetch';

/** What a failed attempt records on the document row. */
export interface AttemptFailure {
  readonly status: DocumentStatus;
  readonly attempts: number;
  readonly lastAttemptAt: Date;
  /** Null when the outcome is settled (`rejected`): asking again changes nothing. */
  readonly nextAttemptAt: Date | null;
  readonly lastError: string;
  readonly httpStatus: number | null;
}

/**
 * The row after an attempt that produced no bytes. Nothing is written off:
 * `access_denied` and `unreachable` retry on a widening backoff (2 h doubling
 * to 3 days, legacy HARVEST_RETRY_*, tunable per deployment) because
 * borrowers often open a folder days after publishing the link — exactly the
 * window that matters.
 */
export function attemptFailure(
  outcome: Exclude<FetchOutcome, { readonly kind: 'ok' }>,
  previousAttempts: number,
  now: Date,
  policy: RetryPolicy = DEFAULT_RETRY_POLICY,
): AttemptFailure {
  const attempts = previousAttempts + 1;
  const reason = outcome.kind === 'access_denied' ? 'access_denied' : outcome.reason;
  return {
    status: statusForOutcome(outcome),
    attempts,
    lastAttemptAt: now,
    nextAttemptAt: nextAttemptAt(outcome, attempts, now, policy),
    lastError: `${reason}: ${outcome.detail}`.slice(0, 1000),
    httpStatus:
      outcome.kind === 'access_denied'
        ? outcome.status
        : outcome.kind === 'unreachable'
          ? (outcome.status ?? null)
          : null,
  };
}

/** What text extraction leaves on the row, and the rows beside it. */
export interface ExtractedContent {
  /** `fetched` with readable text, `no_text` otherwise (a scan, a cover page, a broken file). */
  readonly status: Extract<DocumentStatus, 'fetched' | 'no_text'>;
  readonly format: DocumentFormat | null;
  readonly pageCount: number | null;
  readonly hasTextLayer: boolean | null;
  readonly text: string;
  readonly truncated: boolean;
  readonly spans: readonly PdfSpan[];
  /** Why no text came out; null when it did. */
  readonly problem: string | null;
}

/**
 * Classifies an extraction. Below `MIN_USEFUL_CHARS` (200) a "successful"
 * parse produced nothing worth reading — an error page served with 200, a
 * cover sheet, or a scan — and is recorded as `no_text` so OCR can revisit it,
 * rather than as a document with requirements nobody can find. The bytes are
 * stored either way: the file is the asset, and the link may not answer twice.
 */
export function extractedContent(outcome: ExtractionOutcome): ExtractedContent {
  switch (outcome.kind) {
    case 'unsupported':
      return empty(null, `unsupported: ${outcome.reason}`);
    case 'failed':
      return empty(outcome.format, `${outcome.reason}: ${outcome.detail}`);
    case 'ok': {
      const { extraction } = outcome;
      const useful = extraction.text.length >= MIN_USEFUL_CHARS;
      return {
        status: useful ? 'fetched' : 'no_text',
        format: extraction.format,
        pageCount: extraction.pageCount,
        hasTextLayer: extraction.hasTextLayer,
        text: extraction.text,
        truncated: extraction.truncated,
        spans: extraction.format === 'pdf' ? extraction.spans : [],
        problem: useful ? null : 'no usable text layer',
      };
    }
  }
}

function empty(format: DocumentFormat | null, problem: string): ExtractedContent {
  return {
    status: 'no_text',
    format,
    pageCount: null,
    hasTextLayer: null,
    text: '',
    truncated: false,
    spans: [],
    problem: problem.slice(0, 1000),
  };
}

/**
 * Whether a file without text is a scan the model can transcribe: a PDF that
 * opened, has pages and no text layer, and is no longer than `maxPages`. A
 * damaged or encrypted file is not one (its page count was never read), and a
 * longer scan is left as it is rather than read in part.
 */
export function isTranscribableScan(content: ExtractedContent, maxPages: number): boolean {
  return (
    content.status === 'no_text' &&
    content.format === 'pdf' &&
    content.hasTextLayer === false &&
    content.pageCount !== null &&
    content.pageCount >= 1 &&
    content.pageCount <= maxPages
  );
}

/**
 * The same scan, recorded as queued for transcription: still `no_text`, with
 * the note that tells the API it is being read (`awaitsTranscription`).
 */
export function queuedForTranscription(content: ExtractedContent): ExtractedContent {
  return {
    ...content,
    problem: `${TRANSCRIPTION_QUEUED_PREFIX}a scan of ${String(content.pageCount ?? 0)} pages`,
  };
}

/** A safe display filename from the URL that served the bytes. */
export function filenameFromUrl(finalUrl: string): string | null {
  const parsed = URL.parse(finalUrl);
  const segment = parsed?.pathname
    .split('/')
    .filter((part) => part !== '')
    .at(-1);
  if (segment === undefined) {
    return null;
  }
  try {
    return decodeURIComponent(segment);
  } catch {
    // A malformed escape is still a usable (if ugly) name.
    return segment;
  }
}
