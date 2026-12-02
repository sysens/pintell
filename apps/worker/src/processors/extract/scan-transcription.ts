import { isTransientFailure, totalInputTokens } from '@pintell/ai';
import {
  type PageBatch,
  type ScanTranscription,
  TRANSCRIPTION_LIMITS,
  TRANSCRIPTION_PROMPT_VERSION,
} from '@pintell/ai/transcription';
import type { ErrorCode, JsonObject } from '@pintell/contracts';
import { splitPdfIsolated } from '@pintell/documents/extract';

import type { ScanText } from './scan-store.js';
import { transcribedText } from './scan-text.js';

/**
 * What the two transcriptions share, an organization's upload
 * (`TranscribeDocumentHandler`) and a public scan (`PublicScanTranscription`):
 * cutting the file into requests, laying the answers out as the document's
 * text, and deciding what a scan none of whose pages came back is.
 */

/** After this many attempts an unanswered transcription is given up, not queued again. */
export const LAST_ATTEMPT = 2;

export interface ScanUsage {
  /** The whole prompt, cached or not: what a quota is settled on. */
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costUsd: number;
}

export function usageOf(transcription: ScanTranscription): ScanUsage {
  return transcription.calls.reduce(
    (sum, call) => ({
      inputTokens: sum.inputTokens + totalInputTokens(call.usage),
      outputTokens: sum.outputTokens + call.usage.outputTokens,
      costUsd: sum.costUsd + call.costUsd,
    }),
    { inputTokens: 0, outputTokens: 0, costUsd: 0 },
  );
}

export type ScanSplit =
  | { readonly kind: 'ok'; readonly pageCount: number; readonly batches: readonly PageBatch[] }
  | { readonly kind: 'failed'; readonly code: ErrorCode; readonly detail: string };

/**
 * The file cut into requests of `TRANSCRIPTION_LIMITS.pagesPerRequest` pages,
 * on an isolated thread. A file that does not open is refused. One longer
 * than `TRANSCRIPTION_LIMITS.maxDocumentPages` is refused too, unless
 * `firstPagesOnly`: then its first pages are cut and the rest left unread,
 * as the text extractor stops a long text at its cap (`DEFAULT_MAX_TEXT_CHARS`,
 * which that many pages already fill). `pageCount` is always the whole file's.
 */
export async function splitScan(
  bytes: Uint8Array,
  options: { readonly firstPagesOnly?: boolean } = {},
): Promise<ScanSplit> {
  const { maxDocumentPages, pagesPerRequest } = TRANSCRIPTION_LIMITS;
  const split = await splitPdfIsolated(
    bytes,
    options.firstPagesOnly === true
      ? { pagesPerPart: pagesPerRequest, firstPages: maxDocumentPages }
      : { pagesPerPart: pagesPerRequest },
    { transfer: true },
  );
  if (split.kind === 'failed') {
    return { kind: 'failed', code: 'unsupported_document', detail: `split: ${split.detail}` };
  }
  if (split.pageCount > maxDocumentPages && options.firstPagesOnly !== true) {
    const detail = `${String(split.pageCount)} pages, more than a transcription reads`;
    return { kind: 'failed', code: 'unsupported_document', detail };
  }
  return {
    kind: 'ok',
    pageCount: split.pageCount,
    batches: split.parts.map((part) => ({
      firstPage: part.firstPage,
      pageCount: part.pageCount,
      pdf: part.bytes,
    })),
  };
}

/** What became of a scan none of whose pages came back. */
export interface EmptyTranscription {
  readonly detail: string;
  /** Some call was answered and billed: asking again would pay again. */
  readonly billed: boolean;
  /** Nothing was billed and the provider may answer later: the queue asks again. */
  readonly retry: boolean;
}

export function emptyTranscription(
  transcription: ScanTranscription,
  attempt: number,
): EmptyTranscription {
  const { failure } = transcription;
  const billed = transcription.calls.length > 0;
  const transient = failure !== null && isTransientFailure(failure.reason);
  return {
    detail: failure === null ? 'no page came back' : `${failure.reason}: ${failure.message}`,
    billed,
    retry: transient && !billed && attempt < LAST_ATTEMPT,
  };
}

/** The pages laid out as the document's text, with the record of what made them. */
export function scanTextOf(
  transcription: ScanTranscription,
  pageCount: number,
): { readonly scanText: ScanText; readonly pagesRead: number; readonly model: string } {
  const text = transcribedText(transcription, pageCount);
  const model = transcription.calls[0]?.model ?? 'unknown';
  return {
    scanText: {
      text: text.text,
      truncated: text.truncated,
      note: text.note,
      transcription: {
        model,
        promptVersion: TRANSCRIPTION_PROMPT_VERSION,
        pages: pageCount,
        missingPages: [...text.missingPages],
        illegibleMarks: text.illegibleMarks,
        ...usageOf(transcription),
        pageSpans: [...text.pageSpans],
      },
    },
    pagesRead: text.pagesRead,
    model,
  };
}

/** The job's result and log line for a scan given its text. */
export function transcribedResult(
  scanText: ScanText,
  pagesRead: number,
  model: string,
  followUps: readonly string[],
): JsonObject {
  const { transcription } = scanText;
  return {
    status: 'transcribed',
    pages: transcription.pages,
    pagesRead,
    missingPages: transcription.missingPages.length,
    illegibleMarks: transcription.illegibleMarks,
    chars: scanText.text.length,
    truncated: scanText.truncated,
    model,
    inputTokens: transcription.inputTokens,
    outputTokens: transcription.outputTokens,
    costUsd: transcription.costUsd,
    followUps: [...followUps],
  };
}
