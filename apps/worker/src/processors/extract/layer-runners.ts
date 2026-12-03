import { type AiFailureReason, isTransientFailure } from '@pintell/ai';
import {
  type ExtractionAnswer,
  type ExtractionOutput,
  type KeyCatalogue,
  planDocument,
  prepareNoticeBody,
  readDocument,
  type RequirementExtractor,
} from '@pintell/ai/extraction';
import {
  type LayerCall,
  layerResult,
  type LayerResult,
  type LayerRunner,
  type LayerUsage,
  type ModelLayer,
} from '@pintell/domain/compliance';

import { type CallShape, planCalls, sourceCalls } from './call-estimate.js';
import { rereadMissedRows } from './criteria-reread.js';
import { cacheTokensOf, groundedReading, type ModelReading, usageOfCalls } from './readings.js';
import type { SpendGate } from './spend-cap.js';

/** A model call that failed for a reason a retry will not fix. */
export interface LayerFailure {
  readonly layer: ModelLayer;
  readonly reason: AiFailureReason;
  readonly message: string;
  /** Null for the notice body. */
  readonly documentId: string | null;
}

export interface RunnerOptions {
  /** Expert-role slugs from `expert_types`, offered to the model as an enum. */
  readonly roleSlugs: readonly string[];
  /** The active requirement keys, taught and offered to the model. */
  readonly keys: KeyCatalogue;
  readonly signal?: AbortSignal | undefined;
  /** Told about every failure that needs a person (see `needsAttention`). */
  readonly onFailure?: ((failure: LayerFailure) => void) | undefined;
  /** Asked before every request; without one, calls are made unchecked (tests, the goldset report). */
  readonly spend?: SpendGate | undefined;
  /** Told about a layer a spend ceiling cut off: neither read nor tried (`stats.interruptedLayers`). */
  readonly onInterrupted?: ((layer: ModelLayer) => void) | undefined;
  /** What documents are read for: everything (the default) or the expert positions alone. */
  readonly answer?: ExtractionAnswer | undefined;
  /** False where the pass stores no scope summary, so none is paid for; asked for by default. */
  readonly withSummary?: boolean | undefined;
}

/** The summary option of a request: left to the extractor's default unless the pass keeps none. */
function summaryOption(options: RunnerOptions): { withScopeSummary?: false } {
  return options.withSummary === false ? { withScopeSummary: false } : {};
}

/**
 * A failure a retry will not fix — a request the API refuses (`bad_request`),
 * a rejected key (`authentication`), an answer that breaks the schema
 * (`invalid_output`), one cut off at `max_tokens` — means the prompt, the
 * schema or the configuration is wrong, and every later call fails the same
 * way. Those are reported; rate limits, timeouts and a cancelled job are not.
 */
export function needsAttention(reason: AiFailureReason): boolean {
  return !isTransientFailure(reason) && reason !== 'aborted';
}

function report(options: RunnerOptions, failure: LayerFailure): void {
  if (needsAttention(failure.reason)) {
    options.onFailure?.(failure);
  }
}

function signalOption(signal: AbortSignal | undefined): { signal?: AbortSignal } {
  return signal === undefined ? {} : { signal };
}

/**
 * Covers the requests about to be made, or says why they may not be: the
 * ceiling is checked call by call, so a pass that started with room stops at
 * the document that no longer fits instead of reading on past the cap.
 */
async function refusedCalls(
  layer: ModelLayer,
  calls: readonly CallShape[],
  options: RunnerOptions,
): Promise<LayerResult | null> {
  const refused = (await options.spend?.cover(calls)) ?? null;
  if (refused === null) {
    return null;
  }
  options.onInterrupted?.(layer);
  return layerResult({ error: `spend_cap: ${refused}`, notes: { skipped_spend_cap: 1 } });
}

/** Drafts of one answer in the layer contract, all attributed to one source. */
function outputResult(
  output: ExtractionOutput,
  documentId: string | null,
  usage: LayerUsage,
  error: string | null,
  notes: Readonly<Record<string, number>>,
): LayerResult {
  const own = <T>(draft: T) => ({ draft, sourceDocumentId: documentId });
  return layerResult({
    requirements: output.requirements.map(own),
    experts: output.expertPositions.map(own),
    evaluationCriteria: output.evaluationCriteria.map(own),
    requiredDocuments: output.requiredDocuments.map(own),
    usage,
    error,
    notes: {
      ...notes,
      malformed: output.rejected.length,
      excluded_keys_returned: output.excludedKeysReturned,
      duplicates_dropped: output.duplicatesDropped,
    },
  });
}

/**
 * L2 over the notice body: bound it at a sentence boundary, ask only when the
 * worth-asking gate says a request can pay off (58% of bodies are
 * announcements that would buy a correct "nothing" at full price). The body
 * is read by every request the full answer takes; what the ones that
 * answered read is kept beside the failure of one that did not.
 */
async function readNoticeBody(
  extractor: RequirementExtractor,
  call: LayerCall,
  options: RunnerOptions,
  readings: ModelReading[],
): Promise<LayerResult> {
  const prepared = prepareNoticeBody(call.noticeBody, call.excludeKeys);
  const notes = {
    sentences_sent: prepared.source.sentencesSent,
    sentences_total: prepared.source.sentencesTotal,
  };
  if (prepared.skip !== null) {
    return layerResult({ notes: { ...notes, [`skipped_${prepared.skip}`]: 1 } });
  }
  const refused = await refusedCalls(
    'L2',
    sourceCalls(prepared.source.text.length, extractor.requests().length),
    options,
  );
  if (refused !== null) {
    return refused;
  }
  const source = await extractor.read(
    {
      sourceText: prepared.source.text,
      kind: 'notice_body',
      roleSlugs: options.roleSlugs,
      keys: options.keys,
      excludeKeys: [...call.excludeKeys],
      referenceYear: call.referenceYear,
      ...summaryOption(options),
    },
    signalOption(options.signal),
  );
  const { calls, failure } = source;
  if (failure !== null) {
    report(options, { layer: 'L2', ...failure, documentId: null });
  }
  const error = failure === null ? null : `${failure.reason}: ${failure.message}`;
  if (source.answered === 0) {
    readings.push({
      layer: 'L2',
      documentId: null,
      summary: null,
      tenderRules: null,
      confidence: null,
      ...cacheTokensOf(calls),
    });
    return layerResult({ usage: usageOfCalls(calls), error, notes });
  }
  const grounded = groundedReading(source.output.tenderRules, prepared.source.text);
  readings.push({
    layer: 'L2',
    documentId: null,
    summary: source.output.scopeSummary,
    tenderRules: grounded.rules,
    confidence: source.output.extractionConfidence,
    ...cacheTokensOf(calls),
  });
  return outputResult(source.output, null, usageOfCalls(calls), error, {
    ...notes,
    ...grounded.notes,
  });
}

/**
 * L3 over one document: whole up to 400k canonical characters (every text the
 * harvester stores), otherwise the scored chunks the plan selected, each read
 * by every request the answer takes. Reading stops at the first chunk with a
 * failed request and keeps what was read up to it.
 */
async function readLinkedDocument(
  extractor: RequirementExtractor,
  call: LayerCall,
  options: RunnerOptions,
  readings: ModelReading[],
): Promise<LayerResult> {
  const document = call.document;
  if (document === null) {
    return layerResult({ error: 'L3 was called without a document' });
  }
  const plan = planDocument(document.text);
  const notes = {
    chunks_total: plan.chunksTotal,
    chunks_selected: plan.selected.length,
    whole_document: plan.wholeDocument ? 1 : 0,
    chunk_cap_reached: plan.chunkCapReached ? 1 : 0,
  };
  if (plan.selected.length === 0) {
    return layerResult({ notes: { ...notes, skipped_no_qualification_language: 1 } });
  }
  const refused = await refusedCalls(
    'L3',
    planCalls(plan, extractor.requests(options.answer).length),
    options,
  );
  if (refused !== null) {
    return refused;
  }
  const reading = await readDocument(
    extractor,
    {
      plan,
      roleSlugs: options.roleSlugs,
      keys: options.keys,
      excludeKeys: [...call.excludeKeys],
      ...(options.answer === undefined ? {} : { answer: options.answer }),
      ...summaryOption(options),
    },
    signalOption(options.signal),
  );
  // The criteria document is read once more for the table rows the reading skipped.
  const rows =
    document.qualificationCriteria === true && plan.wholeDocument
      ? await rereadMissedRows(extractor, document.text, reading, {
          ...options,
          excludeKeys: [...call.excludeKeys],
        })
      : {};
  const grounded = groundedReading(reading.output.tenderRules, document.text);
  readings.push({
    layer: 'L3',
    documentId: document.id,
    summary: reading.output.scopeSummary,
    tenderRules: grounded.rules,
    confidence: reading.answered > 0 ? reading.output.extractionConfidence : null,
    ...cacheTokensOf(reading.calls),
  });
  if (reading.failure !== null) {
    report(options, { layer: 'L3', ...reading.failure, documentId: document.id });
  }
  const error =
    reading.failure === null ? null : `${reading.failure.reason}: ${reading.failure.message}`;
  return outputResult(reading.output, document.id, usageOfCalls(reading.calls), error, {
    ...notes,
    ...grounded.notes,
    chunks_read: reading.chunksRead,
    chunks_aborted: reading.chunksAborted,
    ...rows,
  });
}

/**
 * The model-backed layers for one pass. Without a model there are none, and
 * the pipeline records "not available in this deployment" for each one asked
 * for — a missing key degrades a pass, it never fails a job.
 *
 * `readings` collects what the drafts cannot carry (summary, confidence,
 * cache counters), in call order.
 */
export function createLayerRunners(
  extractor: RequirementExtractor | null,
  options: RunnerOptions,
  readings: ModelReading[],
): Partial<Record<ModelLayer, LayerRunner>> {
  if (extractor === null) {
    return {};
  }
  return {
    L2: (call) => readNoticeBody(extractor, call, options, readings),
    L3: (call) => readLinkedDocument(extractor, call, options, readings),
  };
}
