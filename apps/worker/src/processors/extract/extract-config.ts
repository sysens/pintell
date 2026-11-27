import { type ClaudeClient, type ClaudeRoute, type ModelSettings, priceFor } from '@pintell/ai';
import { EXTRACTION_DEFAULTS, RequirementExtractor } from '@pintell/ai/extraction';
import { ScanTranscriber } from '@pintell/ai/transcription';
import { type EnvSource, EnvValidationError, parseEnv } from '@pintell/server-kit';
import { z } from 'zod';

/** `RequirementExtractor | null`: null without ANTHROPIC_API_KEY (L1 still runs). */
export const REQUIREMENT_EXTRACTOR = Symbol('RequirementExtractor');

/** `ScanTranscriber | null`: null without a model key, like the extractor. */
export const SCAN_TRANSCRIBER = Symbol('ScanTranscriber');

/** `Partial<ModelSettings>` of the paid extract jobs, parsed once when the module is built. */
export const EXTRACTION_MODEL_SETTINGS = Symbol('ExtractionModelSettings');

const UNPRICED =
  'has no published price in @pintell/ai (MODEL_PRICES): the spend ceilings would count its runs as free';

/**
 * Variables only the extraction processors read (README, "Environment").
 * Parsed when the module is built, so a bad value fails the boot rather than
 * the first paid job.
 */
export const extractEnvSchema = z.object({
  /** Model for L2/L3 and summaries; defaults to `@pintell/ai`'s extraction default. */
  EXTRACTION_MODEL: z
    .string()
    .trim()
    .regex(/^claude-[a-z0-9.-]+$/, 'must be a Claude model id such as claude-opus-5')
    .refine((model) => priceFor(model) !== null, UNPRICED)
    .optional(),
});

/**
 * The paid extract jobs' model settings. A model without a price fails the
 * boot, the package default included: every run of it would cost $0 in the
 * books the daily and monthly ceilings are checked against, so the ceilings
 * would never stop it. A price is added to MODEL_PRICES from the provider's
 * published list, never guessed here.
 */
export function extractionModelSettings(source?: EnvSource): Partial<ModelSettings> {
  const env = parseEnv(extractEnvSchema, source);
  if (env.EXTRACTION_MODEL === undefined && priceFor(EXTRACTION_DEFAULTS.model) === null) {
    throw new EnvValidationError([
      { variable: 'EXTRACTION_MODEL', message: `unset, and its default ${UNPRICED}` },
    ]);
  }
  return env.EXTRACTION_MODEL === undefined ? {} : { model: env.EXTRACTION_MODEL };
}

/** The model the extract jobs call: the configured one, else the package default. */
export function extractionModel(settings: Partial<ModelSettings>): string {
  return settings.model ?? EXTRACTION_DEFAULTS.model;
}

/**
 * The extractor for the route the deployment reaches Claude by. Anthropic's
 * API compiles the output schema and refuses the one that holds the whole
 * answer, so there a source is read in parts, three requests for one; a
 * gateway carries the schema as an instruction and reads it in one.
 */
export function createExtractor(
  client: ClaudeClient | null,
  settings: Partial<ModelSettings>,
  route: ClaudeRoute,
): RequirementExtractor | null {
  return client === null
    ? null
    : new RequirementExtractor(client, settings, { schemaCompiled: route !== 'gateway' });
}

/** Scans are transcribed by the model that reads them afterwards: one price list, one setting. */
export function createTranscriber(
  client: ClaudeClient | null,
  settings: Partial<ModelSettings>,
): ScanTranscriber | null {
  return client === null ? null : new ScanTranscriber(client, settings);
}
