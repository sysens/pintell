import { callClaude, type CallMeta } from '../core/claude-call.js';
import type { ClaudeClient, ClaudeRequest } from '../core/claude-client.js';
import type { AiFailure } from '../core/failure.js';
import { DEFAULT_CLAUDE_MODEL, type ModelSettings } from '../core/models.js';
import { buildClaudeRequest, userText } from '../core/request.js';
import { parseJsonAnswer } from '../core/structured-output.js';
import { buildInstruction, buildUserTurn, type SourceKind } from './instructions.js';
import { catalogueKeys, DEFAULT_KEY_CATALOGUE, type KeyCatalogue } from './key-catalogue.js';
import {
  extractionEnvelopeSchema,
  type ExtractionOutput,
  normaliseEnvelope,
  positionsEnvelopeSchema,
} from './normalise.js';
import { type ExtractionAnswer, extractionOutputFormat } from './output-schema.js';
import { extractionSystemPrompt, PROMPT_VERSION } from './prompt/system-prompt.js';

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
  /** What is asked of the text: everything (the default) or the expert positions alone. */
  answer?: ExtractionAnswer;
}

export type ExtractionResult =
  | { ok: true; value: ExtractionOutput; meta: CallMeta }
  | ({ ok: false; meta: CallMeta | null } & AiFailure);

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

  /** The request body, separated from sending it: tests assert on it and a Batches entry reuses it. */
  buildRequest(request: ExtractionRequest): ClaudeRequest {
    if (request.sourceText.trim() === '') {
      throw new RangeError('Nothing to extract from: gate empty sources before calling the model.');
    }
    const answer = request.answer ?? 'all';
    const withScopeSummary =
      answer === 'all' && (request.withScopeSummary ?? request.kind !== 'document_chunk');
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
      settings: this.settings,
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
    const envelope =
      request.answer === 'positions'
        ? parseJsonAnswer(call.text, positionsEnvelopeSchema)
        : parseJsonAnswer(call.text, extractionEnvelopeSchema);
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
