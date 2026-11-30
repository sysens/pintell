import type { ExtractionAnswer, KeyCatalogue, RequirementExtractor } from '@pintell/ai/extraction';
import type { ExtractionLayer } from '@pintell/contracts';
import {
  type ExtractionDocument,
  type ExtractionOutcome,
  type ModelLayer,
  runExtraction,
} from '@pintell/domain/compliance';

import { abortedByShutdown } from '../../runtime/interruptions.js';
import { createLayerRunners, type LayerFailure } from './layer-runners.js';
import type { ModelReading } from './readings.js';
import type { SpendGate } from './spend-cap.js';

export interface PipelineInput {
  readonly layers: readonly ExtractionLayer[];
  /** Canonical notice body: what L1 and L2 read and what their quotes are grounded against. */
  readonly noticeBody: string;
  /** Readable documents with canonical text; the domain orders them by kind and caps them. */
  readonly documents: readonly ExtractionDocument[];
  readonly referenceYear: number | null;
  /** Keys an earlier phase established; a layer is never paid to find them again. */
  readonly seedKeys: Iterable<string>;
  /** Keys an earlier phase read by rule: L2 skips them, L3 still reads the documents' version. */
  readonly ruleSeedKeys?: Iterable<string> | undefined;
  readonly roleSlugs: readonly string[];
  /** The active requirement-key vocabulary the model is offered. */
  readonly keys: KeyCatalogue;
  /** Null without a model key: L1 still runs, L2/L3 are recorded as not available. */
  readonly extractor: RequirementExtractor | null;
  readonly signal?: AbortSignal | undefined;
  /** Told about a model failure a retry will not fix (reported to the error tracker). */
  readonly onLayerFailure?: ((failure: LayerFailure) => void) | undefined;
  /** The public spend ceilings, asked before every request; none for an organization's upload. */
  readonly spend?: SpendGate | undefined;
  /** What documents are read for: everything (the default) or the expert positions alone. */
  readonly answer?: ExtractionAnswer | undefined;
  /**
   * Whether the pass keeps a scope summary (`RunContext.withSummary`). False
   * leaves the summary out of every request, so a pass that would discard
   * it does not pay for it; true, the default, asks as the extractor does.
   */
  readonly withSummary?: boolean | undefined;
}

export interface PipelineResult {
  readonly outcome: ExtractionOutcome;
  readonly readings: readonly ModelReading[];
  /** Wall time of the whole pass. */
  readonly durationMs: number;
  /**
   * Model layers cut off by a spend ceiling met mid-pass or by the worker's
   * shutdown: neither read nor tried, so they cost the notice no attempt.
   */
  readonly interrupted: readonly ModelLayer[];
}

/**
 * The layers the pass lost to the process rather than to the tender: once
 * the shutdown aborted the signal, every model layer that reported an error
 * was cut off by it.
 */
function cutByShutdown(outcome: ExtractionOutcome, signal: AbortSignal | undefined): ModelLayer[] {
  if (!abortedByShutdown(signal)) {
    return [];
  }
  return outcome.layers.flatMap((report) =>
    report.layer !== 'L1' && report.error !== null ? [report.layer] : [],
  );
}

/**
 * One pass of the layer stack. Nothing here persists and nothing holds a
 * database connection: the model calls run first, the caller writes the
 * outcome afterwards in one short transaction.
 */
export async function runPipeline(
  input: PipelineInput,
  clock: () => number = () => performance.now(),
): Promise<PipelineResult> {
  const readings: ModelReading[] = [];
  const interrupted = new Set<ModelLayer>();
  const started = clock();
  const outcome = await runExtraction({
    layers: input.layers,
    noticeBody: input.noticeBody,
    documents: input.documents,
    referenceYear: input.referenceYear,
    seedKeys: input.seedKeys,
    ruleSeedKeys: input.ruleSeedKeys,
    runners: createLayerRunners(
      input.extractor,
      {
        roleSlugs: input.roleSlugs,
        keys: input.keys,
        signal: input.signal,
        onFailure: input.onLayerFailure,
        spend: input.spend,
        answer: input.answer,
        withSummary: input.withSummary,
        onInterrupted: (layer) => interrupted.add(layer),
      },
      readings,
    ),
    clock,
  });
  for (const layer of cutByShutdown(outcome, input.signal)) {
    interrupted.add(layer);
  }
  return {
    outcome,
    readings,
    durationMs: Math.round(clock() - started),
    interrupted: [...interrupted],
  };
}

/** The publication year of `YYYY-MM-DD`, for "within the last N years". */
export function referenceYearOf(noticeDate: string | null): number | null {
  const year = noticeDate === null ? Number.NaN : Number(noticeDate.slice(0, 4));
  return Number.isInteger(year) && year > 1900 ? year : null;
}
