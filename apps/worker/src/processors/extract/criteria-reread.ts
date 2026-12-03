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
 * After a whole reading of a qualification-criteria document: the numbered
 * rows of its criteria tables no requirement quotes from are read again, alone,
 * in one requirements request (`@pintell/ai` `criteria-rows.ts` says why), and
 * what it returns joins the reading. Nothing is asked when the reading failed,
 * answered nothing, asked for no requirements, or the document has no such
 * table; the request is covered like any other and skipped past the ceiling.
 *
 * Returns the layer notes: rows found, rows missed, rows a quote now comes
 * from, and whether the second request was skipped or failed.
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
  const missed = rowsWithoutQuote(rows, quotes());
  const notes = { criteria_rows: rows.length, criteria_rows_missed: missed.length };
  const extract = rowsExtract(missed);
  if (extract === '') {
    return notes;
  }
  if (((await options.spend?.cover(sourceCalls(extract.length, 1))) ?? null) !== null) {
    return { ...notes, criteria_rows_reread_skipped: 1 };
  }
  const answered = await rereadRows(
    extractor,
    reading,
    {
      extract,
      roleSlugs: options.roleSlugs,
      excludeKeys: options.excludeKeys,
      keys: options.keys,
    },
    options.signal === undefined ? {} : { signal: options.signal },
  );
  return {
    ...notes,
    criteria_rows_recovered: missed.length - rowsWithoutQuote(missed, quotes()).length,
    ...(answered ? {} : { criteria_rows_reread_failed: 1 }),
  };
}
