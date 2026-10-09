import type { ClaudeMessage } from './claude-client.js';
import { matchModelKey } from './models.js';

/** USD per million tokens. */
export interface ModelPrice {
  input: number;
  output: number;
  /** Cache reads; 0.1× input unless the model has its own published rate. */
  cacheRead: number;
  /** 5-minute cache writes, 1.25× input. This package only writes 5-minute entries. */
  cacheWrite: number;
}

function priced(input: number, output: number, cacheRead = input * 0.1): ModelPrice {
  return { input, output, cacheRead, cacheWrite: input * 1.25 };
}

/**
 * Published per-model rates (bundled Claude API documentation, 2026-09).
 * Recorded here rather than fetched so a run is costed at the price that was
 * true when it ran; a run re-costed later against a changed list is not a
 * measurement. Opus 5.5 and Fable 5.1 publish their own cache-read rates
 * (0.05× and 0.025×), which the generic 0.1× would overstate. Opus 4.8 is
 * listed because the refusal fallback bills its attempts at the fallback
 * model's rates.
 */
export const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = {
  'claude-opus-5': priced(5, 25),
  'claude-opus-5-5': priced(4, 20, 0.2),
  'claude-sonnet-5': priced(2, 10),
  'claude-haiku-4-5': priced(1, 5),
  'claude-fable-5': priced(10, 50),
  'claude-fable-5-1': priced(10, 50, 0.25),
  'claude-opus-4-8': priced(5, 25),
};

/** Token counts of one model attempt. `inputTokens` is the uncached remainder only. */
export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
}

export const ZERO_USAGE: TokenUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
};

/** One billed attempt: which model ran and what it consumed. */
export interface UsageLine {
  model: string;
  usage: TokenUsage;
}

/**
 * Rates a model gateway publishes for what it serves, keyed by the model id its
 * answers carry (`cleanapis.com/claude-sonnet-5`, see core/gateway). A gateway
 * bills by its own list, not Anthropic's, so its runs are costed at it.
 */
const gatewayPrices = new Map<string, ModelPrice>();

export function publishGatewayPrices(prices: ReadonlyMap<string, ModelPrice>): void {
  for (const [model, price] of prices) {
    gatewayPrices.set(model, price);
  }
}

/**
 * A model's rates: a gateway's own when it published them, else the
 * published Claude rates of the model behind the gateway prefix — an
 * estimate rather than the 0 that would let a spend cap never trip.
 */
export function priceFor(model: string): ModelPrice | null {
  const published = gatewayPrices.get(model);
  if (published !== undefined) {
    return published;
  }
  const bare = model.slice(model.lastIndexOf('/') + 1).replace(/\.(\d)/gu, '-$1');
  const key = matchModelKey(bare, Object.keys(MODEL_PRICES));
  return key === null ? null : (MODEL_PRICES[key] ?? null);
}

/**
 * Cost of one attempt in USD, rounded to the micro-dollar. An unknown model
 * costs 0: a guessed price would quietly corrupt every spend report, and the
 * console shows the model id beside the figure so the gap is visible. A
 * spend ceiling must never read that 0 as "free": the worker refuses to boot
 * with an unpriced extraction model and holds every paid call at its
 * `priceFor` worst case before making it, refusing a call it cannot price.
 */
export function estimateCost(model: string, usage: TokenUsage): number {
  const price = priceFor(model);
  if (price === null) {
    return 0;
  }
  // A price per million tokens is micro-dollars per token.
  const micro =
    usage.inputTokens * price.input +
    usage.outputTokens * price.output +
    usage.cacheReadInputTokens * price.cacheRead +
    usage.cacheCreationInputTokens * price.cacheWrite;
  return Math.round(micro) / 1_000_000;
}

export function addUsage(left: TokenUsage, right: TokenUsage): TokenUsage {
  return {
    inputTokens: left.inputTokens + right.inputTokens,
    outputTokens: left.outputTokens + right.outputTokens,
    cacheReadInputTokens: left.cacheReadInputTokens + right.cacheReadInputTokens,
    cacheCreationInputTokens: left.cacheCreationInputTokens + right.cacheCreationInputTokens,
  };
}

/** Everything the prompt occupied, cached or not — the size a quota counts. */
export function totalInputTokens(usage: TokenUsage): number {
  return usage.inputTokens + usage.cacheReadInputTokens + usage.cacheCreationInputTokens;
}

/**
 * The billed attempts behind one response.
 *
 * With the server-side refusal fallback, top-level `usage` covers only the
 * attempt that produced the returned message; `usage.iterations` is the
 * per-attempt record. An attempt declined before any output is reported there
 * but not billed (it has no output tokens); a mid-stream decline bills its
 * partial; the fallback attempt bills at the fallback model's rates. Without a
 * fallback the top-level usage is the whole story.
 */
export function usageLines(message: Pick<ClaudeMessage, 'model' | 'usage'>): UsageLine[] {
  const iterations = message.usage.iterations ?? [];
  const fellBack = iterations.some((entry) => entry.type === 'fallback_message');
  if (!fellBack) {
    return [{ model: message.model, usage: topLevelUsage(message.usage) }];
  }
  const lines: UsageLine[] = [];
  for (const entry of iterations) {
    if (entry.type === 'fallback_message') {
      lines.push({ model: entry.model, usage: iterationUsage(entry) });
    } else if (entry.type === 'message' && entry.output_tokens > 0) {
      lines.push({ model: entry.model ?? message.model, usage: iterationUsage(entry) });
    }
  }
  return lines;
}

interface IterationCounts {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
}

function iterationUsage(entry: IterationCounts): TokenUsage {
  return {
    inputTokens: entry.input_tokens,
    outputTokens: entry.output_tokens,
    cacheReadInputTokens: entry.cache_read_input_tokens,
    cacheCreationInputTokens: entry.cache_creation_input_tokens,
  };
}

function topLevelUsage(usage: ClaudeMessage['usage']): TokenUsage {
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadInputTokens: usage.cache_read_input_tokens ?? 0,
    cacheCreationInputTokens: usage.cache_creation_input_tokens ?? 0,
  };
}

/** Summed usage and cost of the attempts behind one response. */
export function costOfLines(lines: readonly UsageLine[]): { usage: TokenUsage; costUsd: number } {
  let usage = ZERO_USAGE;
  let micro = 0;
  for (const line of lines) {
    usage = addUsage(usage, line.usage);
    micro += Math.round(estimateCost(line.model, line.usage) * 1_000_000);
  }
  return { usage, costUsd: micro / 1_000_000 };
}
