import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ensureError } from '@pintell/contracts';
import { createDatabase } from '@pintell/db';

import { BOILERPLATE_DUPLICATES } from '../similar/representative.js';
import {
  measureRepresentatives,
  type PassageMeasure,
  type RepresentativeEvaluation,
  type StrategySummary,
  summariseEvaluation,
} from '../similar/representative-eval.js';

/**
 * `bun run eval:representative [--sample N] [--show] [--json]` — how common,
 * across the archive, the passage each notice's similar-awards panel matches
 * on is, against the notice's first passage (legacy `eval_representative`).
 * One read-only transaction; nothing is embedded, written or billed.
 */

export const USAGE = 'usage: eval:representative [--sample N] [--show] [--json]';
const DEFAULT_SAMPLE = 30;
const MAX_SAMPLE = 1000;
/** Chosen passages `--show` prints, each cut to a line. */
const SHOWN = 12;
const SHOWN_CHARS = 110;

export interface EvalArgs {
  readonly sample: number;
  readonly show: boolean;
  readonly json: boolean;
}

export function parseEvalArgs(argv: readonly string[]): EvalArgs {
  let sample = DEFAULT_SAMPLE;
  let show = false;
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const [flag = '', inline] = (argv[index] ?? '').split('=', 2);
    if (flag === '--show' && inline === undefined) {
      show = true;
      continue;
    }
    if (flag === '--json' && inline === undefined) {
      json = true;
      continue;
    }
    if (flag !== '--sample') {
      throw new RangeError(`unknown argument ${argv[index] ?? ''}\n${USAGE}`);
    }
    let value = inline;
    if (value === undefined) {
      index += 1;
      value = argv[index];
    }
    sample = Number(value);
    if (!Number.isSafeInteger(sample) || sample < 1 || sample > MAX_SAMPLE) {
      throw new RangeError(
        `--sample needs a whole number from 1 to ${String(MAX_SAMPLE)}\n${USAGE}`,
      );
    }
  }
  return { sample, show, json };
}

/** DATABASE_URL, checked without echoing it: it carries the database password. */
export function databaseUrl(env: Readonly<Record<string, string | undefined>>): string {
  const value = env.DATABASE_URL?.trim() ?? '';
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url === null || !['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('DATABASE_URL must be set to a postgres:// URL (see .env.example).');
  }
  return value;
}

function decimal(value: number | null): string {
  return value === null ? '-' : value.toFixed(1);
}

function percent(rate: number | null): string {
  return rate === null ? '-' : `${Math.round(rate * 100)}%`;
}

function strategy(label: string, summary: StrategySummary, ceiling: number): string[] {
  return [
    label,
    `  median duplicates  ${decimal(summary.medianDuplicates).padStart(6)}`,
    `  mean duplicates    ${decimal(summary.meanDuplicates).padStart(6)}`,
    `  boilerplate rate   ${percent(summary.boilerplateRate).padStart(6)}  still at the ceiling of ${String(ceiling)}`,
    `  distinctive rate   ${percent(summary.distinctiveRate).padStart(6)}  shared with fewer than ${String(BOILERPLATE_DUPLICATES)} notices`,
    `  on topic           ${percent(summary.onTopicRate).padStart(6)}  repeats a word of the title`,
  ];
}

export function formatEvaluation(
  evaluation: RepresentativeEvaluation,
  measures: readonly PassageMeasure[],
  show: boolean,
): string {
  const { measured, ceiling } = evaluation;
  const shown = show
    ? measures
        .slice(0, SHOWN)
        .map(
          (measure) =>
            `  ${measure.noticeId}  dup=${String(measure.chosen.duplicates).padStart(3)}  ${measure.chosen.content.replace(/\s+/gu, ' ').slice(0, SHOWN_CHARS)}`,
        )
    : [];
  return [
    `Measured ${String(measured)} of ${String(evaluation.requested)} notices (up to ${String(evaluation.candidates)} candidates each, ceiling ${String(ceiling)})`,
    ...shown,
    '',
    ...strategy('first passage (the centroid it replaced)', evaluation.first, ceiling),
    ...strategy('chosen passage (current)', evaluation.chosen, ceiling),
    '',
    `  more distinctive on ${String(evaluation.moreDistinctive)}/${String(measured)} notices (${percent(measured === 0 ? null : evaluation.moreDistinctive / measured)})`,
    `  less distinctive on ${String(evaluation.lessDistinctive)}/${String(measured)}: a topical passage outranked a rarer one`,
    '',
  ].join('\n');
}

export async function runRepresentativeEval(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
  write: (text: string) => void,
): Promise<number> {
  const args = parseEvalArgs(argv);
  const handle = createDatabase({
    url: databaseUrl(env),
    maxConnections: 1,
    applicationName: 'pintell-eval-representative',
  });
  try {
    const measures = await handle.db.transaction((tx) => measureRepresentatives(tx, args.sample), {
      accessMode: 'read only',
    });
    if (measures.length === 0) {
      throw new Error(
        'No indexed notice with embedded passages to measure; run the indexer first.',
      );
    }
    const evaluation = summariseEvaluation(measures, args.sample);
    write(
      args.json
        ? `${JSON.stringify({ ...evaluation, ...(args.show ? { measures } : {}) }, null, 2)}\n`
        : formatEvaluation(evaluation, measures, args.show),
    );
    return 0;
  } finally {
    await handle.close();
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  runRepresentativeEval(process.argv.slice(2), process.env, (text) =>
    process.stdout.write(text),
  ).then(
    (code) => {
      process.exitCode = code;
    },
    (caught: Error) => {
      const error = ensureError(caught);
      process.stderr.write(`representative evaluation failed: ${error.name}: ${error.message}\n`);
      process.exitCode = 1;
    },
  );
}
