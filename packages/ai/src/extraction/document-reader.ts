import { REVIEW_CONFIDENCE_THRESHOLD } from '@pintell/contracts';

import type { CallMeta } from '../core/claude-call.js';
import { addUsage, type TokenUsage, ZERO_USAGE } from '../core/cost.js';
import type { AiFailure } from '../core/failure.js';
import type { DocumentPlan } from './documents.js';
import type { KeyCatalogue } from './key-catalogue.js';
import type { ExtractionOutput } from './normalise.js';
import type { ExtractionAnswer } from './output-schema.js';
import type { RequirementExtractor } from './requirement-extractor.js';
import { mergeTenderRules } from './tender-rules.js';

export interface DocumentReadRequest {
  plan: DocumentPlan;
  roleSlugs: readonly string[];
  excludeKeys?: readonly string[];
  /** The active requirement-key vocabulary, the same for every chunk. */
  keys?: KeyCatalogue;
  /** What is asked of every chunk: everything (the default) or the expert positions alone. */
  answer?: ExtractionAnswer;
}

export interface DocumentReading {
  /** Everything read, merged across chunks; empty when nothing was selected. */
  output: ExtractionOutput;
  /** The failure that stopped reading; what earlier chunks produced is kept. */
  failure: AiFailure | null;
  usage: TokenUsage;
  costUsd: number;
  /** One entry per model call made, in order. */
  calls: CallMeta[];
  chunksRead: number;
  /** Selected chunks never requested because an earlier one failed. */
  chunksAborted: number;
}

export function emptyOutput(): ExtractionOutput {
  return {
    requirements: [],
    expertPositions: [],
    evaluationCriteria: [],
    requiredDocuments: [],
    scopeSummary: null,
    tenderRules: null,
    extractionConfidence: 1,
    needsReview: false,
    rejected: [],
    excludedKeysReturned: 0,
    duplicatesDropped: 0,
  };
}

/**
 * Reads the chunks a plan selected, in document order, and merges them.
 *
 * Reading stops at the first failure and keeps what earlier chunks produced: a
 * failure here is almost always a condition of the run (a rate limit, an
 * outage) rather than of one chunk's text, and continuing would multiply one
 * systemic failure by the chunk cap. The overlap between chunks, and summary
 * tables restating the body, produce the same criterion twice; the first
 * occurrence wins, because it is the chunk the reader is sent to.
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
  };
  const { plan } = request;
  for (const [position, chunk] of plan.selected.entries()) {
    const result = await extractor.extract(
      {
        sourceText: chunk.text,
        kind: plan.wholeDocument ? 'document' : 'document_chunk',
        roleSlugs: request.roleSlugs,
        excludeKeys: request.excludeKeys ?? [],
        ...(request.keys === undefined ? {} : { keys: request.keys }),
        ...(request.answer === undefined ? {} : { answer: request.answer }),
        chunk: plan.wholeDocument ? null : { index: chunk.index, total: chunk.total },
      },
      options,
    );
    if (result.meta !== null) {
      reading.calls.push(result.meta);
      reading.usage = addUsage(reading.usage, result.meta.usage);
      reading.costUsd = Math.round((reading.costUsd + result.meta.costUsd) * 1e6) / 1e6;
    }
    if (!result.ok) {
      reading.failure = { reason: result.reason, message: result.message };
      reading.chunksAborted = plan.selected.length - position - 1;
      break;
    }
    reading.chunksRead += 1;
    mergeInto(reading.output, result.value, reading.chunksRead === 1, chunk.index);
  }
  return reading;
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
