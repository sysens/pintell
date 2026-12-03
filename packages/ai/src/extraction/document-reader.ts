import { REVIEW_CONFIDENCE_THRESHOLD } from '@pintell/contracts';

import type { CallMeta } from '../core/claude-call.js';
import { addUsage, type TokenUsage, ZERO_USAGE } from '../core/cost.js';
import type { AiFailure } from '../core/failure.js';
import type { DocumentPlan } from './documents.js';
import type { KeyCatalogue } from './key-catalogue.js';
import type { ExtractionOutput } from './normalise.js';
import type { ExtractionAnswer } from './output-schema.js';
import type { RequirementExtractor } from './requirement-extractor.js';
import { emptyOutput } from './source-reading.js';
import { mergeTenderRules } from './tender-rules.js';

export interface DocumentReadRequest {
  plan: DocumentPlan;
  roleSlugs: readonly string[];
  excludeKeys?: readonly string[];
  /** The active requirement-key vocabulary, the same for every chunk. */
  keys?: KeyCatalogue;
  /** What is asked of every chunk: everything (the default) or one part of it. */
  answer?: ExtractionAnswer;
  /**
   * Ask for the scope summary. Left out, a document read whole is asked for
   * one and a chunk is not (`ExtractionRequest.withScopeSummary`); false
   * where the caller keeps no summary, which then costs nothing.
   */
  withScopeSummary?: boolean;
}

export interface DocumentReading {
  /** Everything read, merged across chunks; empty when nothing was selected. */
  output: ExtractionOutput;
  /** The failure that stopped reading; what was read before it, and beside it, is kept. */
  failure: AiFailure | null;
  usage: TokenUsage;
  costUsd: number;
  /** One entry per model call made, in order. */
  calls: CallMeta[];
  /** Chunks every request of which was answered. */
  chunksRead: number;
  /** Selected chunks never requested because an earlier one failed. */
  chunksAborted: number;
  /** Requests that gave a usable answer, over all chunks: zero means nothing was read at all. */
  answered: number;
}

/**
 * Reads the chunks a plan selected, in document order, and merges them. Each
 * chunk is read by every request its answer takes (`RequirementExtractor.read`).
 *
 * Reading stops at the first chunk with a failed request and keeps what was
 * read up to it, the answered requests of that chunk included: a failure here
 * is almost always a condition of the run (a rate limit, an outage) rather
 * than of one chunk's text, and continuing would multiply one systemic
 * failure by the chunk cap. The overlap between chunks, and summary tables
 * restating the body, produce the same criterion twice; the first occurrence
 * wins, because it is the chunk the reader is sent to.
 */
export async function readDocument(
  extractor: RequirementExtractor,
  request: DocumentReadRequest,
  options: { signal?: AbortSignal } = {},
): Promise<DocumentReading> {
  const reading: DocumentReading = {
    output: emptyOutput(),
    failure: null,
    usage: ZERO_USAGE,
    costUsd: 0,
    calls: [],
    chunksRead: 0,
    chunksAborted: 0,
    answered: 0,
  };
  const { plan } = request;
  for (const [position, chunk] of plan.selected.entries()) {
    const source = await extractor.read(
      {
        sourceText: chunk.text,
        kind: plan.wholeDocument ? 'document' : 'document_chunk',
        roleSlugs: request.roleSlugs,
        excludeKeys: request.excludeKeys ?? [],
        ...(request.keys === undefined ? {} : { keys: request.keys }),
        ...(request.answer === undefined ? {} : { answer: request.answer }),
        ...(request.withScopeSummary === undefined
          ? {}
          : { withScopeSummary: request.withScopeSummary }),
        chunk: plan.wholeDocument ? null : { index: chunk.index, total: chunk.total },
      },
      options,
    );
    for (const call of source.calls) {
      reading.calls.push(call);
      reading.usage = addUsage(reading.usage, call.usage);
      reading.costUsd = Math.round((reading.costUsd + call.costUsd) * 1e6) / 1e6;
    }
    if (source.answered > 0) {
      mergeInto(reading.output, source.output, reading.answered === 0, chunk.index);
      reading.answered += source.answered;
    }
    if (source.failure !== null) {
      reading.failure = source.failure;
      reading.chunksAborted = plan.selected.length - position - 1;
      break;
    }
    reading.chunksRead += 1;
  }
  return reading;
}

export interface RowsRereadRequest {
  /** `rowsExtract` of the rows a reading returned nothing for. */
  extract: string;
  roleSlugs: readonly string[];
  excludeKeys?: readonly string[];
  keys?: KeyCatalogue;
}

/**
 * Asks once more, for the requirements alone, about the criteria-table rows a
 * whole reading returned nothing for (`criteria-rows.ts`), and adds what comes
 * back to `reading`: its rows, calls and cost. The extract is read as a part
 * of the document, so only what it states is returned; its confidence, which
 * judges a fragment, does not lower the document's. A failed request leaves the
 * reading as it was, failure and all: the rows it did return are not undone.
 * Returns whether the request was answered.
 */
export async function rereadRows(
  extractor: RequirementExtractor,
  reading: DocumentReading,
  request: RowsRereadRequest,
  options: { signal?: AbortSignal } = {},
): Promise<boolean> {
  const source = await extractor.read(
    {
      sourceText: request.extract,
      kind: 'document_chunk',
      chunk: null,
      answer: 'requirements',
      withScopeSummary: false,
      roleSlugs: request.roleSlugs,
      excludeKeys: request.excludeKeys ?? [],
      ...(request.keys === undefined ? {} : { keys: request.keys }),
    },
    options,
  );
  for (const call of source.calls) {
    reading.calls.push(call);
    reading.usage = addUsage(reading.usage, call.usage);
    reading.costUsd = Math.round((reading.costUsd + call.costUsd) * 1e6) / 1e6;
  }
  if (source.answered === 0) {
    return false;
  }
  const { output } = reading;
  const before = output.requirements.length;
  appendUnique(output.requirements, source.output.requirements, (row) => [
    row.key,
    row.evidenceQuote,
  ]);
  output.duplicatesDropped +=
    source.output.duplicatesDropped +
    source.output.requirements.length -
    (output.requirements.length - before);
  output.excludedKeysReturned += source.output.excludedKeysReturned;
  output.rejected.push(
    ...source.output.rejected.map((row) => ({ ...row, reason: `rows: ${row.reason}` })),
  );
  reading.answered += source.answered;
  return true;
}

function mergeInto(
  target: ExtractionOutput,
  next: ExtractionOutput,
  first: boolean,
  chunkIndex: number,
): void {
  const before = rowCount(target);
  const offered = rowCount(next);
  appendUnique(target.requirements, next.requirements, (row) => [row.key, row.evidenceQuote]);
  appendUnique(target.expertPositions, next.expertPositions, (row) => [
    row.title,
    row.evidenceQuote,
  ]);
  appendUnique(target.evaluationCriteria, next.evaluationCriteria, (row) => [
    row.criterion,
    row.evidenceQuote,
  ]);
  appendUnique(target.requiredDocuments, next.requiredDocuments, (row) => [row.name]);

  const after = rowCount(target);
  target.duplicatesDropped += next.duplicatesDropped + offered - (after - before);
  target.excludedKeysReturned += next.excludedKeysReturned;
  target.rejected.push(
    ...next.rejected.map((row) => ({
      ...row,
      reason: `chunk ${String(chunkIndex)}: ${row.reason}`,
    })),
  );
  target.scopeSummary ??= next.scopeSummary;
  target.tenderRules = mergeTenderRules([target.tenderRules, next.tenderRules]);
  // The least confident chunk decides: one garbled part of a document is
  // enough to send the run to a reviewer.
  target.extractionConfidence = first
    ? next.extractionConfidence
    : Math.min(target.extractionConfidence, next.extractionConfidence);
  target.needsReview = target.extractionConfidence < REVIEW_CONFIDENCE_THRESHOLD;
}

/** Case-folded identity of a row; the same sentence quoted twice is the same row. */
function appendUnique<T>(target: T[], rows: readonly T[], identity: (row: T) => string[]): void {
  const key = (row: T) => identity(row).join('\u0000').toLowerCase();
  const seen = new Set(target.map(key));
  for (const row of rows) {
    if (!seen.has(key(row))) {
      seen.add(key(row));
      target.push(row);
    }
  }
}

function rowCount(output: ExtractionOutput): number {
  return (
    output.requirements.length +
    output.expertPositions.length +
    output.evaluationCriteria.length +
    output.requiredDocuments.length
  );
}
