import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ambiguityFlagSchema,
  appliesToSchema,
  ensureError,
  expressionNodeSchema,
  requirementTierSchema,
  vendorCapabilitySchema,
  verdictSchema,
} from '@pintell/contracts';
import {
  type GoldCase,
  goldVerdicts,
  M3_TARGETS,
  type VerdictMetrics,
  verdictMetrics,
} from '@pintell/domain/compliance';
import { z } from 'zod';

/**
 * `bun run eval:m3 [dir] [--json]` — the decision engine against the M3 gold
 * set (M3 §6): each `evaluation/m3/*.json` holds one tender's criteria as a
 * subject-matter reader wrote them, a few firm profiles and the reader's
 * verdict for every pair. Reports agreement, the false-pass rate on gate and
 * minimum criteria, the similar-work false fails and the unknown share beside
 * the pilot's targets. No model, no database: the engine alone.
 */

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../..');
const DEFAULT_DIR = join(ROOT, 'evaluation', 'm3');

const goldCaseFileSchema = z.object({
  id: z.string().min(1),
  referenceYear: z.number().int().min(1990).max(2100),
  criteria: z
    .array(
      z.object({
        id: z.string().min(1),
        key: z.string().min(1),
        label: z.string().optional(),
        tier: requirementTierSchema,
        semantic: z.boolean().default(false),
        appliesTo: appliesToSchema.default('single'),
        isMandatory: z.boolean().default(true),
        ambiguityFlags: z.array(ambiguityFlagSchema).default([]),
        expression: expressionNodeSchema,
      }),
    )
    .min(1),
  profiles: z.record(z.string(), vendorCapabilitySchema),
  expected: z.record(z.string(), z.record(z.string(), verdictSchema)),
});

/** One labelled file as the engine reads it; a malformed file names itself. */
export function parseGoldCase(fileName: string, raw: string): GoldCase {
  const parsed = goldCaseFileSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) {
    throw new TypeError(`${fileName}: ${parsed.error.message}`);
  }
  const file = parsed.data;
  return {
    id: file.id,
    referenceYear: file.referenceYear,
    profiles: file.profiles,
    expected: file.expected,
    criteria: file.criteria.map((criterion) => ({
      id: criterion.id,
      tier: criterion.tier,
      semantic: criterion.semantic,
      requirement: {
        key: criterion.key,
        label: criterion.label,
        expression: criterion.expression,
        appliesTo: criterion.appliesTo,
        isMandatory: criterion.isMandatory,
        ambiguityFlags: criterion.ambiguityFlags,
      },
    })),
  };
}

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;

function line(name: string, value: number, target: number, atMost: boolean): string {
  const met = atMost ? value <= target : value >= target;
  return `  ${name.padEnd(24)} ${percent(value).padStart(7)}   target ${atMost ? '<=' : '>='} ${percent(target)}   ${met ? 'met' : 'NOT MET'}`;
}

export function formatM3Report(cases: number, metrics: VerdictMetrics): string {
  const pairs = (rows: VerdictMetrics['falsePasses']) =>
    rows.map(
      (row) =>
        `    ${row.caseId} / ${row.profile} / ${row.criterionId}: expected ${row.expected}, got ${row.actual}`,
    );
  return [
    `M3 gold set: ${cases} tenders, ${metrics.total} labelled verdicts`,
    line('agreement', metrics.agreement, M3_TARGETS.agreement, false),
    line('gate/minimum false pass', metrics.gateFalsePass, M3_TARGETS.gateFalsePass, true),
    line('similar-work false fail', metrics.semanticFalseFail, M3_TARGETS.semanticFalseFail, true),
    line('unknown share', metrics.unknownShare, M3_TARGETS.unknownShare, true),
    ...(metrics.falsePasses.length > 0 ? ['  false passes:', ...pairs(metrics.falsePasses)] : []),
    ...(metrics.semanticFalseFails.length > 0
      ? ['  similar-work false fails:', ...pairs(metrics.semanticFalseFails)]
      : []),
    '',
  ].join('\n');
}

export async function runM3Evaluation(
  args: readonly string[],
  write: (text: string) => void,
): Promise<number> {
  const dir = args.find((arg) => !arg.startsWith('--')) ?? DEFAULT_DIR;
  const files = (await readdir(dir)).filter((name) => name.endsWith('.json')).sort();
  const cases = await Promise.all(
    files.map(async (name) => parseGoldCase(name, await readFile(join(dir, name), 'utf8'))),
  );
  const metrics = verdictMetrics(cases.flatMap(goldVerdicts));
  write(
    args.includes('--json')
      ? `${JSON.stringify({ cases: cases.length, metrics, targets: M3_TARGETS }, null, 2)}\n`
      : formatM3Report(cases.length, metrics),
  );
  return 0;
}

const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  runM3Evaluation(process.argv.slice(2), (text) => process.stdout.write(text)).then(
    (code) => {
      process.exitCode = code;
    },
    (caught: Error) => {
      const error = ensureError(caught);
      process.stderr.write(`M3 evaluation failed: ${error.name}: ${error.message}\n`);
      process.exitCode = 1;
    },
  );
}
