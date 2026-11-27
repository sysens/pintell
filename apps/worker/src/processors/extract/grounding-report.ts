import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { claudeRoute, createConfiguredClaudeClient, DEFAULT_CLAUDE_MODEL } from '@pintell/ai';
import {
  DEFAULT_KEY_CATALOGUE,
  PROMPT_VERSION,
  type RequirementExtractor,
} from '@pintell/ai/extraction';
import { ensureError, type ExtractionLayer } from '@pintell/contracts';
import { sourceVerifier } from '@pintell/domain/compliance';
import { canonical } from '@pintell/domain/text';
import { anthropicEnv, type EnvSource, parseEnv } from '@pintell/server-kit';
import { z } from 'zod';

import { createExtractor, extractEnvSchema } from './extract-config.js';
import { type GoldsetNotice, parseGoldset } from './goldset.js';
import { runPipeline } from './pipeline.js';

/**
 * `bun run eval:grounding [min-rate]` — the grounding rate of the production
 * extraction pipeline over the gold set (L-67, evaluation/README.md).
 *
 * L1 always runs; L2 and L3 only with ANTHROPIC_API_KEY (paid calls: run by
 * hand, with a spend-limited key). The gold set has no annotations yet, so
 * only grounding is measured — the share of extracted quotes found verbatim,
 * after canonicalisation, in the notice body plus its documents. Precision
 * and recall are not measured, and the output says so.
 */

export const GROUNDING_NOTE =
  'Grounding only: the gold set has no annotations, so precision and recall are not measured.';

export interface NoticeGrounding {
  readonly id: string;
  readonly requirements: number;
  readonly quotes: number;
  readonly grounded: number;
  /** Null when the notice produced no quote at all. */
  readonly rate: number | null;
  readonly error: string | null;
}

export interface GroundingReport {
  readonly measured: 'grounding';
  readonly note: string;
  readonly promptVersion: string;
  readonly model: string | null;
  readonly layers: string;
  readonly notices: readonly NoticeGrounding[];
  readonly total: {
    readonly quotes: number;
    readonly grounded: number;
    readonly rate: number | null;
    readonly emptyNotices: number;
  };
}

export interface GroundingOptions {
  readonly layers: readonly ExtractionLayer[];
  readonly extractor: RequirementExtractor | null;
}

/** `part / whole` to four decimals; null rather than zero when there is no whole. */
export function ratio(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 10_000) / 10_000;
}

/** One notice through the pipeline, its quotes checked against body + documents. */
export async function groundNotice(
  notice: GoldsetNotice,
  options: GroundingOptions,
): Promise<NoticeGrounding> {
  const result = await runPipeline({
    layers: options.layers,
    noticeBody: canonical(notice.body),
    documents: notice.documents.map((document, index) => ({
      id: `${notice.id}-document-${String(index + 1)}`,
      kind: document.kind,
      url: document.url,
      text: canonical(document.text),
    })),
    referenceYear: null,
    seedKeys: [],
    roleSlugs: [],
    keys: DEFAULT_KEY_CATALOGUE,
    extractor: options.extractor,
  });
  const { outcome } = result;
  const verify = sourceVerifier([notice.body, ...notice.documents.map((d) => d.text)].join('\n\n'));
  const quotes = [
    ...outcome.requirements,
    ...outcome.experts,
    ...outcome.evaluationCriteria,
    ...outcome.requiredDocuments,
  ].map((item) => item.draft.evidenceQuote);
  const grounded = quotes.filter((quote) => verify(quote) === 'verified').length;
  return {
    id: notice.id,
    requirements: outcome.requirements.length,
    quotes: quotes.length,
    grounded,
    rate: ratio(grounded, quotes.length),
    error: outcome.error,
  };
}

export function summariseGrounding(
  notices: readonly NoticeGrounding[],
  meta: { readonly model: string | null; readonly layers: readonly ExtractionLayer[] },
): GroundingReport {
  const quotes = notices.reduce((sum, notice) => sum + notice.quotes, 0);
  const grounded = notices.reduce((sum, notice) => sum + notice.grounded, 0);
  return {
    measured: 'grounding',
    note: GROUNDING_NOTE,
    promptVersion: PROMPT_VERSION,
    model: meta.model,
    layers: meta.layers.join(','),
    notices,
    total: {
      quotes,
      grounded,
      rate: ratio(grounded, quotes),
      emptyNotices: notices.filter((notice) => notice.requirements === 0).length,
    },
  };
}

const reportEnvSchema = z.object({
  ...anthropicEnv.shape,
  ...extractEnvSchema.shape,
  GOLDSET_DIR: z.string().trim().min(1).optional(),
});

const thresholdSchema = z.coerce.number().min(0).max(1);

/** Exit code: 1 when the overall rate is below the threshold given as the first argument. */
export async function runGroundingReport(
  argv: readonly string[],
  env: EnvSource,
  write: (text: string) => void,
): Promise<number> {
  const config = parseEnv(reportEnvSchema, env);
  const threshold = argv[0] === undefined ? null : thresholdSchema.parse(argv[0]);
  const directory =
    config.GOLDSET_DIR ?? resolve(import.meta.dirname, '../../../../../evaluation/goldset');
  const files = (await readdir(directory)).filter((name) => name.endsWith('.txt')).sort();
  const access = {
    anthropicApiKey: config.ANTHROPIC_API_KEY,
    gatewayUrl: config.LLM_GATEWAY_URL,
    gatewayApiKey: config.LLM_GATEWAY_API_KEY,
  };
  const model = config.EXTRACTION_MODEL ?? DEFAULT_CLAUDE_MODEL;
  // Read as the worker reads: in parts on Anthropic's API, in one request through a gateway.
  const extractor = createExtractor(
    createConfiguredClaudeClient(access),
    { model },
    claudeRoute(access),
  );
  const layers: ExtractionLayer[] = extractor === null ? ['L1'] : ['L1', 'L2', 'L3'];
  const notices: NoticeGrounding[] = [];
  for (const file of files) {
    const notice = parseGoldset(file, await readFile(join(directory, file), 'utf8'));
    notices.push(await groundNotice(notice, { layers, extractor }));
  }
  const report = summariseGrounding(notices, { model: extractor === null ? null : model, layers });
  write(`${JSON.stringify(report, null, 2)}\n`);
  return threshold !== null && (report.total.rate ?? 0) < threshold ? 1 : 0;
}

const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  runGroundingReport(process.argv.slice(2), process.env, (text) => process.stdout.write(text)).then(
    (code) => {
      process.exitCode = code;
    },
    (caught: Error) => {
      const error = ensureError(caught);
      process.stderr.write(`grounding report failed: ${error.name}: ${error.message}\n`);
      process.exitCode = 1;
    },
  );
}
