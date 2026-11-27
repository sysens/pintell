import { EVIDENCE_DEFAULTS, PROJECT_DEFAULTS, priceFor, SIMILARITY_DEFAULTS } from '@pintell/ai';
import { type DocumentPlan, extractionMaxTokens } from '@pintell/ai/extraction';
import { TRANSCRIPTION_LIMITS, transcriptionMaxTokens } from '@pintell/ai/transcription';

/**
 * Conservative characters per token for a reservation. Legal English runs
 * nearer four; three over-reserves slightly, and the settle step then books
 * what the provider actually billed.
 */
const CHARS_PER_TOKEN = 3;
/** The cached system prompt plus per-call instructions, rounded up. */
const PROMPT_OVERHEAD_TOKENS = 8_000;

/** The most one model request may occupy and bill. */
export interface CallShape {
  readonly inputTokens: number;
  readonly maxOutputTokens: number;
}

function promptTokens(sourceChars: number): number {
  return Math.ceil(Math.max(0, sourceChars) / CHARS_PER_TOKEN) + PROMPT_OVERHEAD_TOKENS;
}

/**
 * One extraction request over `sourceChars` of text: its prompt and its whole
 * output budget, which is larger for a long document read whole.
 */
export function extractionCall(sourceChars: number): CallShape {
  return {
    inputTokens: promptTokens(sourceChars),
    maxOutputTokens: extractionMaxTokens(sourceChars),
  };
}

/** Tokens one extraction request may count against an organization's quota. */
export function extractionCallTokens(sourceChars: number): number {
  const call = extractionCall(sourceChars);
  return call.inputTokens + call.maxOutputTokens;
}

/**
 * The requests one reading of a source makes: `requests` of them
 * (`RequirementExtractor.requests`), each showing the model the whole text
 * and each free to fill its whole output budget.
 */
export function sourceCalls(sourceChars: number, requests: number): CallShape[] {
  return Array.from({ length: requests }, () => extractionCall(sourceChars));
}

/**
 * The requests `readDocument` makes for a plan: every selected chunk, the
 * whole document being one, read by `requests` requests.
 */
export function planCalls(plan: DocumentPlan, requests: number): CallShape[] {
  return plan.selected.flatMap((chunk) => sourceCalls(chunk.text.length, requests));
}

/**
 * One transcription request over `pages` pages of a scan: every page reaches
 * the model as an image, and the answer may fill its whole output budget.
 */
export function transcriptionCall(pages: number): CallShape {
  return {
    inputTokens:
      TRANSCRIPTION_LIMITS.promptTokens + pages * TRANSCRIPTION_LIMITS.inputTokensPerPage,
    maxOutputTokens: transcriptionMaxTokens(pages),
  };
}

/**
 * Tokens the transcription of one scan may count against an organization's
 * quota: one request per batch of pages, each asked once (`ScanTranscriber`
 * repeats only a request that was never answered, which bills nothing).
 */
export function transcriptionTokens(batchPages: readonly number[]): number {
  return batchPages
    .map(transcriptionCall)
    .reduce((sum, call) => sum + call.inputTokens + call.maxOutputTokens, 0);
}

/** One similarity judgement over `promptChars` of criterion and records. */
export function similarityCall(promptChars: number): CallShape {
  return {
    inputTokens: promptTokens(promptChars),
    maxOutputTokens: SIMILARITY_DEFAULTS.maxTokens,
  };
}

/** One evidence check of one profile over `promptChars` of requirements and profile. */
export function evidenceCall(promptChars: number): CallShape {
  return {
    inputTokens: promptTokens(promptChars),
    maxOutputTokens: EVIDENCE_DEFAULTS.maxTokens,
  };
}

/** One reading of a present position and its web-search results, `promptChars` long. */
export function projectCall(promptChars: number): CallShape {
  return {
    inputTokens: promptTokens(promptChars),
    maxOutputTokens: PROJECT_DEFAULTS.maxTokens,
  };
}

/** The smallest request a paid job makes: no source text, the full output budget. */
export const SMALLEST_CALL: CallShape = extractionCall(0);

/**
 * What `calls` may bill at most at `model`'s published rates: every prompt
 * token at the dearer of the input and cache-write rates, and the whole output
 * budget spent. Null when the model has no price — an unpriced call is never
 * taken for a free one.
 */
export function worstCaseUsd(model: string, calls: readonly CallShape[]): number | null {
  const price = priceFor(model);
  if (price === null) {
    return null;
  }
  const inputRate = Math.max(price.input, price.cacheWrite);
  // A price per million tokens is micro-dollars per token.
  const micro = calls.reduce(
    (sum, call) => sum + call.inputTokens * inputRate + call.maxOutputTokens * price.output,
    0,
  );
  return Math.ceil(micro) / 1_000_000;
}
