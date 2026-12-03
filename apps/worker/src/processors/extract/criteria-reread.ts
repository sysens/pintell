import {
  answerCarries,
  criteriaRows,
  type DocumentReading,
  type ExtractionAnswer,
  type KeyCatalogue,
  type RequirementExtractor,
  rereadRows,
  rowsExtract,
  rowsWithoutQuote,
} from '@pintell/ai/extraction';

import { sourceCalls } from './call-estimate.js';
import type { SpendGate } from './spend-cap.js';

export interface RowsRereadOptions {
  readonly roleSlugs: readonly string[];
  readonly keys: KeyCatalogue;
  readonly excludeKeys: readonly string[];
  readonly answer?: ExtractionAnswer | undefined;
  readonly spend?: SpendGate | undefined;
  readonly signal?: AbortSignal | undefined;
}

/**
 * Rows one request is asked about. Asked about fourteen at once, the model
 * returned 5, 14 and 6 of them in three readings; three at once came back
 * whole every time, five mostly (EBRD-43048406, 2026-12-03). The rows are
 * not the problem, a long list is: the request stops partway, ending normally.
 */
export const ROWS_PER_REREAD = 5;

/** Rounds of asking: a second for the rows the first still left out. */
export const MAX_REREAD_ROUNDS = 2;

/**
 * After a whole reading of a qualification-criteria document: the numbered
 * rows of its criteria tables no requirement quotes from are read again, alone
 * (`@pintell/ai` `criteria-rows.ts` says why), `ROWS_PER_REREAD` to a
 * requirements request, the requests side by side; what they return joins the
 * reading. The rows still unquoted get one more round, unless the round before
 * recovered none: a row that states no condition of its own ("compliance with
 * the conditions of the ITP" alone came back empty three times of three) is
 * not asked about forever. Nothing is asked when the reading failed, answered
 * nothing, asked for no requirements, or the document has no such table; a
 * round is covered like any other request and skipped past the ceiling.
 *
 * Returns the layer notes: rows found, rows missed, rows a quote now comes
 * from, requests made, and whether a round was skipped or a request failed.
 */
export async function rereadMissedRows(
  extractor: RequirementExtractor,
  text: string,
  reading: DocumentReading,
  options: RowsRereadOptions,
): Promise<Record<string, number>> {
  if (
    reading.failure !== null ||
    reading.answered === 0 ||
    !answerCarries(options.answer ?? 'all', 'requirements')
  ) {
    return {};
  }
  const rows = criteriaRows(text);
  if (rows.length === 0) {
    return {};
  }
  const quotes = () => reading.output.requirements.map((row) => row.evidenceQuote);
  const missedAtFirst = rowsWithoutQuote(rows, quotes());
  const tally = { requests: 0, failed: 0, skipped: 0 };
  let missed = missedAtFirst;
  for (let round = 0; round < MAX_REREAD_ROUNDS && missed.length > 0; round += 1) {
    const extracts = batches(missed, ROWS_PER_REREAD)
      .map((batch) => rowsExtract(batch))
      .filter((extract) => extract !== '');
    const calls = extracts.flatMap((extract) => sourceCalls(extract.length, 1));
    if (((await options.spend?.cover(calls)) ?? null) !== null) {
      tally.skipped = 1;
      break;
    }
    const answered = await Promise.all(
      extracts.map((extract) =>
        rereadRows(
          extractor,
          reading,
          {
            extract,
            roleSlugs: options.roleSlugs,
            excludeKeys: options.excludeKeys,
            keys: options.keys,
          },
          options.signal === undefined ? {} : { signal: options.signal },
        ),
      ),
    );
    tally.requests += extracts.length;
    tally.failed += answered.filter((ok) => !ok).length;
    const left = rowsWithoutQuote(missed, quotes());
    if (left.length === missed.length) {
      break;
    }
    missed = left;
  }
  return {
    criteria_rows: rows.length,
    criteria_rows_missed: missedAtFirst.length,
    criteria_rows_recovered:
      missedAtFirst.length - rowsWithoutQuote(missedAtFirst, quotes()).length,
    criteria_reread_requests: tally.requests,
    ...(tally.skipped > 0 ? { criteria_rows_reread_skipped: 1 } : {}),
    ...(tally.failed > 0 ? { criteria_rows_reread_failed: tally.failed } : {}),
  };
}

/** `items` in runs of `size`, in order. */
function batches<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    out.push(items.slice(start, start + size));
  }
  return out;
}
