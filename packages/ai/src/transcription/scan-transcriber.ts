import { type AiFeature, ensureError } from '@pintell/contracts';

import {
  type CallMeta,
  classifySdkError,
  describeCall,
  failureForStop,
  messageText,
} from '../core/claude-call.js';
import type { ClaudeClient, ClaudeMessage, ClaudeRequest } from '../core/claude-client.js';
import { type AiFailure, isTransientFailure } from '../core/failure.js';
import { DEFAULT_CLAUDE_MODEL, type ModelSettings } from '../core/models.js';
import { buildClaudeRequest } from '../core/request.js';
import { illegibleMarks, parsePages } from './page-text.js';
import {
  TRANSCRIPTION_PROMPT_VERSION,
  TRANSCRIPTION_SYSTEM_PROMPT,
  transcriptionInstruction,
} from './transcription-prompt.js';

/**
 * How a scan is cut into requests and what each may bill. Measured on Opus 5
 * over a nine-page Russian Terms of Reference (3,000 characters a page): 1,650
 * input and 1,250 output tokens a page. `outputTokensPerPage` is over twice
 * that, since an answer cut off at `max_tokens` loses its last page; only what
 * is generated is billed.
 */
export const TRANSCRIPTION_LIMITS = {
  /**
   * The longest scan that is transcribed. A longer one is left unread rather
   * than read in part: at these rates 150 dense pages already reserve more
   * tokens than a default monthly budget holds.
   */
  maxDocumentPages: 150,
  /** Pages per request: an answer of a few minutes, and a failure that costs ten pages, not the file. */
  pagesPerRequest: 10,
  /** What a page occupies in the prompt: its image (at most 1,568 tokens) and the little text a scan carries. */
  inputTokensPerPage: 1_800,
  outputTokensPerPage: 2_800,
  /** The system prompt and the instruction, and the thinking a low-effort answer may open with. */
  promptTokens: 1_000,
  outputTokensBase: 2_000,
  /** Requests in flight for one document. */
  concurrency: 3,
} as const;

/** Transcription copies; it does not weigh. Low effort is the setting for it. */
export const TRANSCRIPTION_DEFAULTS: ModelSettings = {
  model: DEFAULT_CLAUDE_MODEL,
  effort: 'low',
  maxTokens: transcriptionMaxTokens(TRANSCRIPTION_LIMITS.pagesPerRequest),
  refusalFallback: true,
};

/** The output budget of one request over `pages` pages. */
export function transcriptionMaxTokens(pages: number): number {
  return TRANSCRIPTION_LIMITS.outputTokensBase + pages * TRANSCRIPTION_LIMITS.outputTokensPerPage;
}

/** Consecutive pages of a scan, as a PDF that holds exactly them. */
export interface PageBatch {
  /** The number, in the whole document, of the first page of `pdf` (1-based). */
  readonly firstPage: number;
  readonly pageCount: number;
  readonly pdf: Uint8Array;
}

export interface TranscribedPage {
  /** The page's number in the whole document. */
  readonly page: number;
  /** Empty for a page with nothing to transcribe (a drawing, a blank sheet). */
  readonly text: string;
  /** Places the transcriber could not read and marked instead of guessing. */
  readonly illegibleMarks: number;
}

export interface ScanTranscription {
  /** The pages that were transcribed, in document order. */
  readonly pages: readonly TranscribedPage[];
  /** Pages no answer holds: their request failed, was cut off, or skipped them. */
  readonly missingPages: readonly number[];
  /** Every answered call, billed whether or not its pages were usable. */
  readonly calls: readonly CallMeta[];
  /** The first failure, when any request did not give all its pages. */
  readonly failure: AiFailure | null;
}

interface BatchOutcome {
  readonly pages: readonly TranscribedPage[];
  readonly missing: readonly number[];
  readonly meta: CallMeta | null;
  readonly failure: AiFailure | null;
}

/**
 * Who pays for a transcription, as its calls are logged: an organization's
 * upload (`transcription`) or a public scan (`public_transcription`, which
 * the public spend ceilings count).
 */
export type TranscriptionFeature = Extract<AiFeature, 'transcription' | 'public_transcription'>;

export interface TranscribeOptions {
  readonly signal?: AbortSignal;
  /** Defaults to `transcription`. */
  readonly feature?: TranscriptionFeature;
}

export interface TranscriberDependencies {
  /** Monotonic milliseconds, for durations. */
  now?: () => number;
  concurrency?: number;
}

function wholeBatch(batch: PageBatch): number[] {
  return Array.from({ length: batch.pageCount }, (_, index) => batch.firstPage + index);
}

/**
 * Transcribes a scanned PDF page by page through Claude's PDF input, which
 * shows the model every page as an image. The pages come back as plain text
 * under page markers; whatever the answer does not hold is reported as
 * missing, never invented.
 *
 * Model and transport failures are data here as everywhere in this package.
 * A request that failed without being billed (a dropped connection, an
 * overloaded API) is tried once more after the others; one that was answered
 * is not asked again, so a document never costs more than its plan.
 */
export class ScanTranscriber {
  private readonly settings: ModelSettings;

  constructor(
    private readonly client: ClaudeClient,
    settings: Partial<ModelSettings> = {},
    private readonly dependencies: TranscriberDependencies = {},
  ) {
    this.settings = { ...TRANSCRIPTION_DEFAULTS, ...settings };
  }

  /** The request for one batch; a Message Batches entry can reuse it. */
  buildRequest(batch: PageBatch): ClaudeRequest {
    if (batch.pageCount < 1 || batch.pdf.byteLength === 0) {
      throw new RangeError('A page batch holds at least one page.');
    }
    return buildClaudeRequest({
      settings: { ...this.settings, maxTokens: transcriptionMaxTokens(batch.pageCount) },
      system: TRANSCRIPTION_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'document',
              source: {
                type: 'base64',
                media_type: 'application/pdf',
                data: Buffer.from(batch.pdf).toString('base64'),
              },
            },
            { type: 'text', text: transcriptionInstruction(batch.pageCount) },
          ],
        },
      ],
    });
  }

  async transcribe(
    batches: readonly PageBatch[],
    options: TranscribeOptions = {},
  ): Promise<ScanTranscription> {
    const outcomes = await this.#run(batches, options);
    const again = batches.filter((_, index) => {
      const outcome = outcomes[index];
      return (
        outcome?.meta === null &&
        outcome.failure !== null &&
        isTransientFailure(outcome.failure.reason)
      );
    });
    const retried = await this.#run(again, options);
    for (const [index, batch] of again.entries()) {
      const outcome = retried[index];
      if (outcome !== undefined) {
        outcomes[batches.indexOf(batch)] = outcome;
      }
    }
    return {
      pages: outcomes.flatMap((outcome) => outcome.pages).sort((a, b) => a.page - b.page),
      missingPages: outcomes.flatMap((outcome) => outcome.missing).sort((a, b) => a - b),
      calls: outcomes.flatMap((outcome) => (outcome.meta === null ? [] : [outcome.meta])),
      failure: outcomes.find((outcome) => outcome.failure !== null)?.failure ?? null,
    };
  }

  /** Every batch, a few at a time, each outcome at its batch's index. */
  async #run(batches: readonly PageBatch[], options: TranscribeOptions): Promise<BatchOutcome[]> {
    const outcomes: BatchOutcome[] = [];
    let next = 0;
    const lanes = Math.min(
      batches.length,
      this.dependencies.concurrency ?? TRANSCRIPTION_LIMITS.concurrency,
    );
    const lane = async (): Promise<void> => {
      for (let index = next++; index < batches.length; index = next++) {
        const batch = batches[index];
        if (batch !== undefined) {
          outcomes[index] = await this.#one(batch, options);
        }
      }
    };
    await Promise.all(Array.from({ length: lanes }, lane));
    return outcomes;
  }

  async #one(batch: PageBatch, options: TranscribeOptions): Promise<BatchOutcome> {
    const now = this.dependencies.now ?? (() => performance.now());
    const started = now();
    let message: ClaudeMessage;
    try {
      message = await this.client.send(this.buildRequest(batch), {
        feature: options.feature ?? 'transcription',
        ...(options.signal === undefined ? {} : { signal: options.signal }),
      });
    } catch (caught) {
      const error = ensureError(caught);
      const reason = classifySdkError(error);
      if (reason === null) {
        throw error;
      }
      return {
        pages: [],
        missing: wholeBatch(batch),
        meta: null,
        failure: { reason, message: error.message.slice(0, 500) },
      };
    }
    const meta = describeCall(message, TRANSCRIPTION_PROMPT_VERSION, Math.round(now() - started));
    const stopped = failureForStop(message);
    const cutOff = message.stop_reason === 'max_tokens';
    if (stopped !== null && !cutOff) {
      return { pages: [], missing: wholeBatch(batch), meta, failure: stopped };
    }
    // What a cut-off answer finished is kept: those pages were paid for and are whole.
    const parsed = parsePages(messageText(message), batch.pageCount, {
      cutOff,
      firstPage: batch.firstPage,
    });
    const offset = batch.firstPage - 1;
    const pages = [...parsed.pages].map(([page, text]) => ({
      page: page + offset,
      text,
      illegibleMarks: illegibleMarks(text),
    }));
    const missing = parsed.missing.map((page) => page + offset);
    const failure: AiFailure | null =
      stopped ??
      (missing.length === 0
        ? null
        : {
            reason: 'invalid_output',
            message: `The answer holds ${String(pages.length)} of ${String(batch.pageCount)} pages.`,
          });
    return { pages, missing, meta, failure };
  }
}
