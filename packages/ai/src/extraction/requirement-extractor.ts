import { callClaude } from '../core/claude-call.js';
import type { ClaudeClient, ClaudeRequest } from '../core/claude-client.js';
import { DEFAULT_CLAUDE_MODEL, type Effort, type ModelSettings } from '../core/models.js';
import { buildClaudeRequest, userText } from '../core/request.js';
import { parseJsonAnswer } from '../core/structured-output.js';
import { buildInstruction, buildUserTurn, type SourceKind } from './instructions.js';
import { catalogueKeys, DEFAULT_KEY_CATALOGUE, type KeyCatalogue } from './key-catalogue.js';
import { answerEnvelopeSchema, normaliseEnvelope } from './normalise.js';
import {
  ANSWER_PARTS,
  answerCarries,
  type ExtractionAnswer,
  extractionOutputFormat,
} from './output-schema.js';
import { extractionSystemPrompt, PROMPT_VERSION } from './prompt/system-prompt.js';
import { type AnswerResult, mergeAnswers, type SourceReading } from './source-reading.js';

/**
 * Extraction defaults. `low` effort is the legacy measured setting for this
 * schema-filling job; 16k tokens leaves room for adaptive thinking, a long
 * requirement list and the three-language summary (`max_tokens` caps thinking
 * and output together, and a truncated JSON answer is a lost call).
 */
export const EXTRACTION_DEFAULTS: ModelSettings = {
  model: DEFAULT_CLAUDE_MODEL,
  effort: 'low',
  maxTokens: 16_000,
  refusalFallback: true,
};

/**
 * The positions request thinks harder than the others. At `low` effort Sonnet
 * 5.5 returned 4 of the 10 positions of one Terms of Reference, 2 of 9 and 4
 * of 15 of two others, and a second reading gave other counts; at `high` it
 * returned 10, 8 and 15, for about four cents more a document (samples 05, 12
 * and 15, 2026-12-04). Requirements and the selection keep the settings' effort.
 */
export const POSITIONS_EFFORT: Effort = 'high';

/**
 * A source past `chars` is a long document read whole, and its answer outgrows
 * the default budget: a 180-page Request for Proposals names thirty-odd
 * positions, each with its qualifications and its quote — the chunked reading
 * of one spent 14k output tokens on them. Its request is given `maxTokens`
 * instead; only what is generated is billed.
 */
export const LONG_DOCUMENT = { chars: 250_000, maxTokens: 32_000 } as const;

/**
 * The output budget of one request over `sourceChars` of text: the settings'
 * own, raised for a long document. The worker reserves quota and spend with
 * the same function, so what is held is what the request may bill.
 */
export function extractionMaxTokens(
  sourceChars: number,
  settingsMaxTokens: number = EXTRACTION_DEFAULTS.maxTokens,
): number {
  return sourceChars > LONG_DOCUMENT.chars
    ? Math.max(settingsMaxTokens, LONG_DOCUMENT.maxTokens)
    : settingsMaxTokens;
}

export interface ExtractionRequest {
  /** Canonical text, already bounded (see `prepareNoticeBody` and `planDocument`). */
  sourceText: string;
  kind: SourceKind;
  /** Expert-role slugs from the taxonomy, offered as the `roleSlug` enum. */
  roleSlugs: readonly string[];
  /** The active requirement-key vocabulary; the seeded canonical list when omitted. */
  keys?: KeyCatalogue;
  /** Keys an earlier layer established: named in the instruction and dropped if returned. */
  excludeKeys?: readonly string[];
  /** Publication year of the notice (notice bodies only). */
  referenceYear?: number | null;
  /** Ask for the three-language scope summary. Defaults to true except for chunks. */
  withScopeSummary?: boolean;
  chunk?: { index: number; total: number } | null;
  /** What is asked of the text: everything (the default) or one part of it. */
  answer?: ExtractionAnswer;
}

export type ExtractionResult = AnswerResult;

export interface ExtractorDependencies {
  /** Monotonic milliseconds, for durations. */
  now?: () => number;
}

/**
 * Reads one source text into Module 1 drafts: requirements, expert positions,
 * evaluation criteria, required documents, the scope summary and an overall
 * confidence. L2 (notice bodies) and L3 (documents) share this one class, so
 * they differ only in what they were shown and asked, never in how the model
 * was configured or its answer parsed.
 *
 * `extract` is one request for one answer; `read` is a source read for an
 * answer by every request that takes (`requests`).
 *
 * Model and transport failures come back as `{ ok: false, reason }`; nothing
 * here throws into a worker job.
 */
export class RequirementExtractor {
  private readonly settings: ModelSettings;

  constructor(
    private readonly client: ClaudeClient,
    settings: Partial<ModelSettings> = {},
    private readonly dependencies: ExtractorDependencies = {},
  ) {
    this.settings = { ...EXTRACTION_DEFAULTS, ...settings };
  }

  /**
   * The requests a reading for `answer` sends over one source: `all` in its
   * parts, since the API refuses the schema that holds the whole answer as too
   * large to compile. What a reading may bill is counted in these: the worker
   * reserves quota and holds spend for each of them.
   */
  requests(answer: ExtractionAnswer = 'all'): readonly ExtractionAnswer[] {
    return answer === 'all' ? ANSWER_PARTS : [answer];
  }

  /**
   * Reads one source for an answer: its requests go out together, since each
   * shows the model the same text and none waits on another, and their
   * answers come back as one. A request that fails leaves the others' rows in
   * place (`mergeAnswers`).
   */
  async read(
    request: ExtractionRequest,
    options: { signal?: AbortSignal } = {},
  ): Promise<SourceReading> {
    const answers = this.requests(request.answer);
    return mergeAnswers(
      await Promise.all(answers.map((answer) => this.extract({ ...request, answer }, options))),
    );
  }

  /** The request body, separated from sending it: tests assert on it and a Batches entry reuses it. */
  buildRequest(request: ExtractionRequest): ClaudeRequest {
    if (request.sourceText.trim() === '') {
      throw new RangeError('Nothing to extract from: gate empty sources before calling the model.');
    }
    const answer = request.answer ?? 'all';
    const withScopeSummary =
      answerCarries(answer, 'scopeSummary') &&
      (request.withScopeSummary ?? request.kind !== 'document_chunk');
    const instruction = buildInstruction({
      kind: request.kind,
      excludeKeys: new Set(request.excludeKeys ?? []),
      referenceYear: request.referenceYear ?? null,
      withScopeSummary,
      chunk: request.chunk ?? null,
      answer,
    });
    const catalogue = request.keys ?? DEFAULT_KEY_CATALOGUE;
    return buildClaudeRequest({
      settings: {
        ...this.settings,
        ...(answer === 'positions' ? { effort: POSITIONS_EFFORT } : {}),
        maxTokens: extractionMaxTokens(request.sourceText.length, this.settings.maxTokens),
      },
      system: extractionSystemPrompt(catalogue),
      messages: [userText(buildUserTurn(instruction, request.sourceText))],
      format: extractionOutputFormat({
        roleSlugs: request.roleSlugs,
        withScopeSummary,
        keys: catalogueKeys(catalogue),
        answer,
      }),
    });
  }

  async extract(
    request: ExtractionRequest,
    options: { signal?: AbortSignal } = {},
  ): Promise<ExtractionResult> {
    const call = await callClaude(this.client, this.buildRequest(request), {
      promptVersion: PROMPT_VERSION,
      feature: 'extraction',
      ...(options.signal === undefined ? {} : { signal: options.signal }),
      ...(this.dependencies.now === undefined ? {} : { now: this.dependencies.now }),
    });
    if (!call.ok) {
      return call;
    }
    const envelope = parseJsonAnswer(call.text, answerEnvelopeSchema(request.answer ?? 'all'));
    if (!envelope.ok) {
      return { ok: false, reason: envelope.reason, message: envelope.message, meta: call.meta };
    }
    const value = normaliseEnvelope(envelope.value, {
      roleSlugs: request.roleSlugs,
      excludeKeys: new Set(request.excludeKeys ?? []),
      offeredKeys: new Set(catalogueKeys(request.keys ?? DEFAULT_KEY_CATALOGUE)),
    });
    return { ok: true, value, meta: call.meta };
  }
}
