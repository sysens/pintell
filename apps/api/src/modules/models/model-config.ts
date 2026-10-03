import { DEFAULT_CLAUDE_MODEL, type Effort, type ModelSettings } from '@pintell/ai';
import type { TierSettings } from '@pintell/ai/chat';
import {
  DEFAULT_COHERE_RERANK_MODEL,
  DEFAULT_RERANK_TIMEOUT_MS,
  RERANK_BACKENDS,
  type RerankBackend,
} from '@pintell/ai/rerank';
import { countryGroupSchema } from '@pintell/contracts';
import { DEFAULT_COUNTRY_GROUP, groupCountries } from '@pintell/domain/tenders';
import { RERANK_TOP_N } from '@pintell/search';
import {
  anthropicEnv,
  type EnvSource,
  envBoolean,
  envInt,
  geminiEnv,
  parseEnv,
} from '@pintell/server-kit';
import { z } from 'zod';

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const satisfies readonly Effort[];
const effortSchema = z.enum(EFFORTS);
const modelSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9.:@-]{1,99}$/, 'must be a model id such as claude-opus-5');

/**
 * Model knobs of the API's interactive, paid calls (chat answers and ToR
 * letters). Everything else that spends tokens runs in the worker. Read once
 * at boot; an invalid value stops the process with every problem listed.
 */
export const modelEnvSchema = z.object({
  ...anthropicEnv.shape,
  ...geminiEnv.shape,
  /** The capable tier: every question the router does not call a lookup. */
  CHAT_MODEL: modelSchema.default(DEFAULT_CLAUDE_MODEL),
  CHAT_EFFORT: effortSchema.default('medium'),
  CHAT_MAX_TOKENS: envInt(1_000, 64_000).default(8_000),
  /** Unset keeps every question on the capable tier (the fast tier stays off). */
  CHAT_FAST_MODEL: modelSchema.optional(),
  CHAT_FAST_EFFORT: effortSchema.default('low'),
  TOR_LETTER_MODEL: modelSchema.default(DEFAULT_CLAUDE_MODEL),
  TOR_LETTER_EFFORT: effortSchema.default('low'),
  TOR_LETTER_MAX_TOKENS: envInt(1_000, 16_000).default(4_000),
  /** Server-side refusal fallback; turn off only on platforms that reject it. */
  AI_REFUSAL_FALLBACK: envBoolean(true),
  /** Per-request timeout of an interactive model call. */
  ANTHROPIC_TIMEOUT_MS: envInt(10_000, 600_000).default(120_000),
  /** The focus region the chat's "open tenders" record counts; `all` counts every country. */
  CHAT_COUNTRY_GROUP: z
    .union([z.literal('all'), countryGroupSchema])
    .default(DEFAULT_COUNTRY_GROUP)
    .refine((group) => group === 'all' || groupCountries(group) !== null, 'unknown country group'),
  /** Second read of the chat's passages (legacy `RAG_RERANK_BACKEND`); `none` keeps retrieval's order. */
  RERANK_BACKEND: z.enum(RERANK_BACKENDS).default('none'),
  COHERE_API_KEY: z.string().min(20, 'is too short to be a Cohere API key').optional(),
  /** A multilingual model reads the Uzbek and Russian passages too. */
  RERANK_MODEL: modelSchema.default(DEFAULT_COHERE_RERANK_MODEL),
  RERANK_TIMEOUT_MS: envInt(500, 30_000).default(DEFAULT_RERANK_TIMEOUT_MS),
  /** Passages kept after a rerank that ran (the brief's 3–5). */
  RERANK_TOP_N: envInt(1, 8).default(RERANK_TOP_N),
});

/** A backend chosen without its key would believe it reranks and silently not. */
const modelEnvWithRules = modelEnvSchema.superRefine((env, context) => {
  if (env.RERANK_BACKEND === 'cohere' && env.COHERE_API_KEY === undefined) {
    context.addIssue({
      code: 'custom',
      path: ['COHERE_API_KEY'],
      message: 'is required when RERANK_BACKEND=cohere',
    });
  }
});

export type ModelEnv = z.output<typeof modelEnvSchema>;

export interface ChatModelConfig {
  readonly deep: TierSettings;
  readonly fast: TierSettings | null;
  readonly maxTokens: number;
  readonly refusalFallback: boolean;
}

export interface RerankConfig {
  readonly backend: RerankBackend;
  readonly cohereApiKey: string | undefined;
  readonly model: string;
  readonly timeoutMs: number;
  readonly topN: number;
}

export interface ModelConfig {
  readonly anthropicApiKey: string | undefined;
  /** An OpenAI-compatible gateway serving Claude; used instead of the key above when set. */
  readonly gatewayUrl: string | undefined;
  readonly gatewayApiKey: string | undefined;
  readonly geminiApiKey: string | undefined;
  readonly timeoutMs: number;
  readonly chat: ChatModelConfig;
  readonly torLetter: ModelSettings;
  /** Null: every country. */
  readonly chatCountryGroup: string | null;
  readonly rerank: RerankConfig;
}

export function toModelConfig(env: ModelEnv): ModelConfig {
  return {
    anthropicApiKey: env.ANTHROPIC_API_KEY,
    gatewayUrl: env.LLM_GATEWAY_URL,
    gatewayApiKey: env.LLM_GATEWAY_API_KEY,
    geminiApiKey: env.GEMINI_API_KEY,
    timeoutMs: env.ANTHROPIC_TIMEOUT_MS,
    chat: {
      deep: { model: env.CHAT_MODEL, effort: env.CHAT_EFFORT },
      fast:
        env.CHAT_FAST_MODEL === undefined
          ? null
          : { model: env.CHAT_FAST_MODEL, effort: env.CHAT_FAST_EFFORT },
      maxTokens: env.CHAT_MAX_TOKENS,
      refusalFallback: env.AI_REFUSAL_FALLBACK,
    },
    torLetter: {
      model: env.TOR_LETTER_MODEL,
      effort: env.TOR_LETTER_EFFORT,
      maxTokens: env.TOR_LETTER_MAX_TOKENS,
      refusalFallback: env.AI_REFUSAL_FALLBACK,
    },
    chatCountryGroup: env.CHAT_COUNTRY_GROUP === 'all' ? null : env.CHAT_COUNTRY_GROUP,
    rerank: {
      backend: env.RERANK_BACKEND,
      cohereApiKey: env.COHERE_API_KEY,
      model: env.RERANK_MODEL,
      timeoutMs: env.RERANK_TIMEOUT_MS,
      topN: env.RERANK_TOP_N,
    },
  };
}

export function loadModelConfig(source: EnvSource = process.env): ModelConfig {
  return toModelConfig(parseEnv(modelEnvWithRules, source));
}
