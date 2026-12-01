import { ensureError, type ScanCheck } from '@pintell/contracts';

import type { RunWrite } from './run-write.js';
import {
  checkQuotedRows,
  checkSummary,
  type QuoteChecks,
  type ScanQuoteCheck,
} from './scan-quote-check.js';
import type { SpendGate } from './spend-cap.js';

/** What the second reading needs of a row, whatever kind of row it is. */
export interface QuotedRow {
  readonly evidenceQuote: string;
  readonly grounding: string;
  readonly sourceDocumentId: string | null;
}

/** Every row of a run, in the order `markRows` lays verdicts back in. */
export function runRows(write: RunWrite): QuotedRow[] {
  const { requirements, experts, criteria, requiredDocuments } = write.rows;
  return [...requirements, ...experts, ...criteria, ...requiredDocuments];
}

/** The run with each row's verdict (one per `runRows` entry) and the count in its stats. */
export function markRows(
  write: RunWrite,
  verdicts: readonly (ScanCheck | undefined)[],
  checks: QuoteChecks,
): RunWrite {
  let at = 0;
  const marked = <Row extends object>(rows: readonly Row[]): Row[] =>
    rows.map((row) => {
      const scanCheck = verdicts[at];
      at += 1;
      return scanCheck === undefined ? row : { ...row, scanCheck };
    });
  const { requirements, experts, criteria, requiredDocuments, otherKeys } = write.rows;
  return {
    ...write,
    run: { ...write.run, stats: { ...write.run.stats, scanCheck: checkSummary(checks) } },
    rows: {
      otherKeys,
      requirements: marked(requirements),
      experts: marked(experts),
      criteria: marked(criteria),
      requiredDocuments: marked(requiredDocuments),
    },
  };
}

/**
 * A public notice pass's second reading: each document the shown rows quote
 * that is a transcribed scan has the pages of those quotes read again
 * (`ScanQuoteCheck`), held on the pass's own spend hold. The run as it is
 * when no shown row quotes a scan, or when the check broke (`onError`): the
 * reading just paid for is stored either way.
 */
export async function checkPublicScans(
  checker: Pick<ScanQuoteCheck, 'check'>,
  write: RunWrite,
  spend: SpendGate,
  options: { readonly signal: AbortSignal; readonly onError: (error: Error) => void },
): Promise<RunWrite> {
  const rows = runRows(write);
  const quoted = new Set(
    rows.flatMap((row) =>
      row.grounding === 'verified' && row.sourceDocumentId !== null ? [row.sourceDocumentId] : [],
    ),
  );
  const verdicts: (ScanCheck | undefined)[] = rows.map(() => undefined);
  const results: QuoteChecks[] = [];
  try {
    for (const documentId of [...quoted].sort()) {
      const at = rows.flatMap((row, index) => (row.sourceDocumentId === documentId ? [index] : []));
      const second = await checkQuotedRows(
        checker,
        { documentId, spend },
        at.map((index) => rows[index] ?? { evidenceQuote: '', grounding: '' }),
        options.signal,
      );
      if (second === null) {
        continue;
      }
      at.forEach((index, place) => {
        verdicts[index] = second.verdicts[place];
      });
      results.push(second);
    }
  } catch (caught) {
    options.onError(ensureError(caught));
    return write;
  }
  if (results.length === 0) {
    return write;
  }
  return markRows(write, verdicts, {
    checks: results.flatMap((result) => result.checks),
    pagesRead: results.reduce((sum, result) => sum + result.pagesRead, 0),
    inputTokens: results.reduce((sum, result) => sum + result.inputTokens, 0),
    outputTokens: results.reduce((sum, result) => sum + result.outputTokens, 0),
    costUsd: results.reduce((sum, result) => sum + result.costUsd, 0),
  });
}
