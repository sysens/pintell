import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ensureError, periodSchema } from '@pintell/contracts';
import { createDatabase, type Executor } from '@pintell/db';
import { databaseEnv, type EnvSource, parseEnv } from '@pintell/server-kit';

import {
  type CorpusGroundingReport,
  type GroundingTally,
  type GroupTally,
  type PeriodRange,
  summariseCorpusGrounding,
} from './corpus-grounding.js';
import { groundingCountsQuery, runCountsQuery } from './corpus-grounding-queries.js';

/**
 * `bun run report:grounding [--from YYYY-MM] [--to YYYY-MM] [--json]` — the
 * grounded, not-found and unchecked rates of every stored extraction, by
 * layer, notice source, month, row kind and evidence origin. Read-only: one
 * read-only transaction, so the tallies and the run counts share a snapshot.
 * No model is called and nothing is written.
 */

export const USAGE = 'usage: report:grounding [--from YYYY-MM] [--to YYYY-MM] [--json]';

export interface ReportArgs {
  readonly range: PeriodRange;
  readonly json: boolean;
}

function period(flag: string, value: string | undefined): string {
  const parsed = periodSchema.safeParse(value);
  if (!parsed.success) {
    throw new RangeError(`${flag} needs a month as YYYY-MM, got ${value ?? 'nothing'}\n${USAGE}`);
  }
  return parsed.data;
}

/** Reads `--from`, `--to` (either `--from 2026-01` or `--from=2026-01`) and `--json`. */
export function parseReportArgs(argv: readonly string[]): ReportArgs {
  let from: string | null = null;
  let to: string | null = null;
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const [flag = '', inline] = (argv[index] ?? '').split('=', 2);
    if (flag === '--json' && inline === undefined) {
      json = true;
      continue;
    }
    if (flag !== '--from' && flag !== '--to') {
      throw new RangeError(`unknown argument ${argv[index] ?? ''}\n${USAGE}`);
    }
    let value = inline;
    if (value === undefined) {
      index += 1;
      value = argv[index];
    }
    if (flag === '--from') {
      from = period(flag, value);
    } else {
      to = period(flag, value);
    }
  }
  if (from !== null && to !== null && from > to) {
    throw new RangeError(`--from ${from} is after --to ${to}`);
  }
  return { range: { from, to }, json };
}

export function loadCorpusGrounding(
  db: Executor,
  range: PeriodRange,
): Promise<CorpusGroundingReport> {
  return db.transaction(
    async (tx) => {
      const rows = await groundingCountsQuery(tx, range);
      const runs = await runCountsQuery(tx, range);
      return summariseCorpusGrounding(rows, runs, range);
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

function percent(rate: number | null): string {
  return rate === null ? '-' : `${(rate * 100).toFixed(1)}%`;
}

function row(label: string, tally: GroundingTally): string {
  const cells = [
    tally.total.toLocaleString('en-US'),
    tally.checked.toLocaleString('en-US'),
    percent(tally.groundedRate),
    percent(tally.notFoundRate),
    percent(tally.uncheckedShare),
  ];
  return `${label.padEnd(26)}${cells.map((cell) => cell.padStart(11)).join('')}`;
}

function section(title: string, groups: readonly GroupTally[]): string[] {
  const rows = groups.map((group) => row(`  ${group.key}`, group));
  return ['', title, ...(rows.length === 0 ? ['  (nothing stored)'] : rows)];
}

export function formatCorpusGrounding(report: CorpusGroundingReport): string {
  const { runs, scope } = report;
  return [
    `Grounding of stored extractions, ${scope.from ?? 'first month'} to ${scope.to ?? 'now'}`,
    'grounded and not found are shares of the checked rows; unchecked is a share of all rows',
    '',
    `${''.padEnd(26)}${['rows', 'checked', 'grounded', 'not found', 'unchecked'].map((cell) => cell.padStart(11)).join('')}`,
    row('all', report.total),
    ...section('by layer', report.byLayer),
    ...section('by notice source', report.bySource),
    ...section('by month', report.byPeriod),
    ...section('by row kind', report.byKind),
    ...section('by evidence', report.byEvidence),
    '',
    `runs: ${String(runs.total)} (ok ${String(runs.ok)}, failed ${String(runs.failed)}, running ${String(runs.running)})`,
    '',
  ].join('\n');
}

export async function runCorpusGroundingReport(
  argv: readonly string[],
  env: EnvSource,
  write: (text: string) => void,
): Promise<number> {
  const args = parseReportArgs(argv);
  const config = parseEnv(databaseEnv, env);
  const handle = createDatabase({
    url: config.DATABASE_URL,
    maxConnections: 1,
    applicationName: 'pintell-grounding-report',
  });
  try {
    const report = await loadCorpusGrounding(handle.db, args.range);
    write(args.json ? `${JSON.stringify(report, null, 2)}\n` : formatCorpusGrounding(report));
    return 0;
  } finally {
    await handle.close();
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  runCorpusGroundingReport(process.argv.slice(2), process.env, (text) =>
    process.stdout.write(text),
  ).then(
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
