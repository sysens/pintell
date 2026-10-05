import { Inject, Module } from '@nestjs/common';
import {
  type EnvSource,
  envBoolean,
  envInt,
  extractionSpendEnv,
  parseEnv,
} from '@pintell/server-kit';
import { z } from 'zod';

/**
 * The worker's feature switches, as far as the console reports them. The API
 * reads the same variables (one `.env` per deployment); the console only shows
 * them and derives defaults from them (extraction depth, focus scope), it never
 * decides whether the worker runs something.
 *
 * Model keys are read for presence only: their value is never kept, and a
 * malformed key is the chat module's problem, not a reason to stop the API.
 */
const consoleEnvSchema = z.object({
  APP_ENV: z.string().trim().min(1).max(32).optional(),
  NODE_ENV: z.string().trim().min(1).max(32).default('development'),
  ANTHROPIC_API_KEY: z.string().optional(),
  LLM_GATEWAY_URL: z.string().optional(),
  LLM_GATEWAY_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  INGEST_FOCUS_ONLY: envBoolean(true),
  FOCUS_COUNTRY_GROUP: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_]{0,31}$/, 'must be a group key such as cis_plus')
    .default('cis_plus'),
  BACKFILL_ENABLED: envBoolean(true),
  HARVEST_ENABLED: envBoolean(true),
  HARVEST_PROJECT_DOCUMENTS: envBoolean(false),
  DOCUMENT_STORAGE_MAX_GB: envInt(1, 10_000).default(20),
  AI_CLASSIFY_ENABLED: envBoolean(false),
  EXTRACTION_ENABLED: envBoolean(false),
  INDEXING_ENABLED: envBoolean(false),
  /** RFP sections are read as part of the ToR for compliance (a test mode that may be turned off). */
  RFP_IN_TOR_COMPLIANCE: envBoolean(true),
  /** Three bank-sync cycles (every 5 minutes) without a completed run is stale. */
  CONSOLE_STALE_SYNC_MINUTES: envInt(5, 10_080).default(15),
  /** New tenders one organization may send for analysis per UTC day (re-reads are free). */
  ANALYSIS_DAILY_LIMIT: envInt(0, 10_000).default(20),
  ...extractionSpendEnv.shape,
});

export interface ConsoleSettings {
  readonly environment: string;
  readonly focusOnly: boolean;
  readonly focusGroup: string;
  readonly backfillEnabled: boolean;
  readonly harvestEnabled: boolean;
  /** The worker mirrors project documents beyond the ESRS. */
  readonly harvestProjectDocuments: boolean;
  /** Stored documents past which the worker fetches nothing new. */
  readonly documentStorageMaxGb: number;
  /** Paid classification of unsure rule labels (the worker's AI_CLASSIFY_ENABLED). */
  readonly aiClassifyEnabled: boolean;
  readonly extractionEnabled: boolean;
  readonly indexingEnabled: boolean;
  readonly rfpInTorCompliance: boolean;
  /** An Anthropic key or a model gateway is configured: L2/L3 can run. */
  readonly modelAvailable: boolean;
  /** How Claude is reached, and the gateway's host when through one (never its key). */
  readonly aiRoute: 'gateway' | 'anthropic' | 'none';
  readonly aiGateway: string | null;
  /** A Gemini key is configured: embeddings can run. */
  readonly embeddingsAvailable: boolean;
  readonly staleSyncMinutes: number;
  /** The worker's ceilings on public extraction spend, in US dollars. */
  readonly extractionDailyCapUsd: number;
  readonly extractionMonthlyCapUsd: number;
  /** Tenders one organization may send for a first analysis per UTC day. */
  readonly analysisDailyLimit: number;
}

/** Anthropic's API, or a gateway serving Claude (both of its settings present). */
function aiRoute(env: z.output<typeof consoleEnvSchema>): ConsoleSettings['aiRoute'] {
  if (env.LLM_GATEWAY_URL !== undefined && env.LLM_GATEWAY_API_KEY !== undefined) {
    return 'gateway';
  }
  return env.ANTHROPIC_API_KEY === undefined ? 'none' : 'anthropic';
}

export function loadConsoleSettings(source: EnvSource = process.env): ConsoleSettings {
  const env = parseEnv(consoleEnvSchema, source);
  return {
    environment: env.APP_ENV ?? env.NODE_ENV,
    focusOnly: env.INGEST_FOCUS_ONLY,
    focusGroup: env.FOCUS_COUNTRY_GROUP,
    backfillEnabled: env.BACKFILL_ENABLED,
    harvestEnabled: env.HARVEST_ENABLED,
    harvestProjectDocuments: env.HARVEST_PROJECT_DOCUMENTS,
    documentStorageMaxGb: env.DOCUMENT_STORAGE_MAX_GB,
    aiClassifyEnabled: env.AI_CLASSIFY_ENABLED,
    extractionEnabled: env.EXTRACTION_ENABLED,
    indexingEnabled: env.INDEXING_ENABLED,
    rfpInTorCompliance: env.RFP_IN_TOR_COMPLIANCE,
    modelAvailable: aiRoute(env) !== 'none',
    aiRoute: aiRoute(env),
    aiGateway:
      aiRoute(env) === 'gateway' ? (URL.parse(env.LLM_GATEWAY_URL ?? '')?.hostname ?? null) : null,
    embeddingsAvailable: env.GEMINI_API_KEY !== undefined,
    staleSyncMinutes: env.CONSOLE_STALE_SYNC_MINUTES,
    extractionDailyCapUsd: env.EXTRACTION_DAILY_CAP_USD,
    extractionMonthlyCapUsd: env.EXTRACTION_MONTHLY_CAP_USD,
    analysisDailyLimit: env.ANALYSIS_DAILY_LIMIT,
  };
}

/** Token of the `ConsoleSettings`. */
export const CONSOLE_SETTINGS = Symbol('CONSOLE_SETTINGS');

export const InjectConsoleSettings = (): PropertyDecorator & ParameterDecorator =>
  Inject(CONSOLE_SETTINGS);

/** Imported by every console area that needs the settings. */
@Module({
  providers: [{ provide: CONSOLE_SETTINGS, useFactory: () => loadConsoleSettings() }],
  exports: [CONSOLE_SETTINGS],
})
export class ConsoleSettingsModule {}
