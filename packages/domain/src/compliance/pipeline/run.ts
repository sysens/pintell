import {
  ensureError,
  type EvaluationCriterionDraft,
  type ExpertPositionDraft,
  type ExtractionLayer,
  type ExtractionRunStatus,
  type RequiredDocumentDraft,
} from '@pintell/contracts';

import { extractL1 } from '../l1/extract.js';
import {
  layerResult,
  mergeLayerResults,
  type ExtractionDocument,
  type LayerProposal,
  type LayerResult,
} from './contract.js';
import {
  ExtractionLedger,
  type AcceptedItem,
  type AcceptedRequirement,
  type Rejection,
} from './ledger.js';
import { L3_MAX_DOCUMENTS, LAYER_ORDER, layerLabel, orderDocuments } from './layers.js';
import { QUALIFICATION_CRITERIA_EXTRA } from './reading-order.js';

/**
 * One extraction pass over a notice: the rules that make the layers a stack.
 *
 * Cheapest first, each layer told which keys are already established; every
 * proposal re-validated and grounded at the boundary; and degrading is the
 * normal case — a missing key, a refused request, a document that will not
 * parse must not erase what an earlier layer found. A pass is `failed` only
 * when nothing was extracted **and** something went wrong: a notice stating no
 * criteria is a correct, common outcome (three notices in four for L1), and
 * marking it failed would misreport the corpus and retry a settled answer
 * forever. Nothing is persisted here; the worker writes the outcome.
 */

export type ModelLayer = Exclude<ExtractionLayer, 'L1'>;

export interface LayerCall {
  readonly layer: ModelLayer;
  readonly noticeBody: string;
  /** The one document an L3 call reads; null for L2. */
  readonly document: ExtractionDocument | null;
  /** Established keys the layer should not look for again (a document is not bound by the rules). */
  readonly excludeKeys: ReadonlySet<string>;
  readonly referenceYear: number | null;
}

export type LayerRunner = (call: LayerCall) => Promise<LayerResult>;

export interface ExtractionRequest {
  readonly layers: readonly ExtractionLayer[];
  /** The sanitised notice body. */
  readonly noticeBody: string;
  /**
   * Readable documents; ordered by kind and capped here at `L3_MAX_DOCUMENTS`,
   * besides the qualification criteria (`ExtractionDocument.qualificationCriteria`).
   */
  readonly documents?: readonly ExtractionDocument[] | undefined;
  /** The notice's publication year, for "within the last N years". */
  readonly referenceYear?: number | null | undefined;
  /** Keys already established for the notice (a later phase must not pay for them again). */
  readonly seedKeys?: Iterable<string> | undefined;
  /**
   * Keys an earlier pass read by rule from the notice body: the notice layer
   * does not pay for them again, a document is still asked (its reading wins).
   */
  readonly ruleSeedKeys?: Iterable<string> | undefined;
  /** Model-backed layers. A layer without a runner is recorded as not available. */
  readonly runners?: Partial<Record<ModelLayer, LayerRunner>> | undefined;
  /** Milliseconds, for timing layers that do not time themselves. Omitted: durations stay null. */
  readonly clock?: (() => number) | undefined;
}

export interface LayerReport {
  readonly layer: ExtractionLayer;
  readonly error: string | null;
  readonly usage: LayerResult['usage'];
  readonly notes: LayerResult['notes'];
  readonly proposals: number;
}

export interface ExtractionOutcome {
  readonly status: Exclude<ExtractionRunStatus, 'running'>;
  readonly layersRequested: readonly ExtractionLayer[];
  readonly layersRun: readonly ExtractionLayer[];
  /** What the run records: the layers that ran, or — if none could — those requested, so no run drops out of the ablation. */
  readonly layerLabel: string;
  readonly requirements: readonly AcceptedRequirement[];
  readonly experts: readonly AcceptedItem<ExpertPositionDraft>[];
  readonly evaluationCriteria: readonly AcceptedItem<EvaluationCriterionDraft>[];
  readonly requiredDocuments: readonly AcceptedItem<RequiredDocumentDraft>[];
  readonly rejections: readonly Rejection[];
  readonly superseded: number;
  /** Positions kept under a shortened quote: the part of it their source holds. */
  readonly requoted: number;
  /** One line per problem, "L2: no API key configured". */
  readonly problems: readonly string[];
  /** The problems joined, capped for the run's error column; null when there were none. */
  readonly error: string | null;
  readonly layers: readonly LayerReport[];
  /** Distinct models and prompt versions, first-seen order — two tiers in one pass are both recorded. */
  readonly models: readonly string[];
  readonly promptVersions: readonly string[];
}

const MAX_ERROR_CHARS = 4000;
const MAX_LAYER_ERROR_CHARS = 500;

function runL1(
  noticeBody: string,
  referenceYear: number | null,
  excludeKeys: ReadonlySet<string>,
): LayerResult {
  const drafts = extractL1(noticeBody, { referenceYear });
  return layerResult({
    requirements: drafts
      .filter((draft) => !excludeKeys.has(draft.key))
      .map((draft) => ({ draft, sourceDocumentId: null })),
    notes: { rules_matched: drafts.length },
  });
}

/** The contract says layers return errors; the pipeline does not rely on it. */
async function guarded(runner: LayerRunner, call: LayerCall): Promise<LayerResult> {
  try {
    return await runner(call);
  } catch (error) {
    const failure = ensureError(error);
    return layerResult({
      error: `${failure.name}: ${failure.message}`.slice(0, MAX_LAYER_ERROR_CHARS),
    });
  }
}

/**
 * Every proposal of an L3 call checked against the document it read, even when
 * the layer forgot to say so — otherwise its quotes would be checked against
 * the notice body and fail for the wrong reason.
 */
function attribute(result: LayerResult, documentId: string): LayerResult {
  const own = <T>(item: LayerProposal<T>): LayerProposal<T> => ({
    ...item,
    sourceDocumentId: item.sourceDocumentId ?? documentId,
  });
  return {
    ...result,
    requirements: result.requirements.map(own),
    experts: result.experts.map(own),
    evaluationCriteria: result.evaluationCriteria.map(own),
    requiredDocuments: result.requiredDocuments.map(own),
  };
}

/**
 * `failed` only when nothing was extracted and something went wrong; a layer
 * that failed beside others that produced rows makes the pass `degraded`.
 */
function runStatus(troubled: boolean, empty: boolean): Exclude<ExtractionRunStatus, 'running'> {
  if (!troubled) {
    return 'ok';
  }
  return empty ? 'failed' : 'degraded';
}

function distinct(values: readonly (string | null)[]): string[] {
  return [
    ...new Set(values.filter((value): value is string => value !== null && value.trim() !== '')),
  ];
}

/**
 * At most `L3_MAX_DOCUMENTS`, and besides them the one named as the
 * qualification criteria, in the order given.
 */
function capDocuments(ordered: readonly ExtractionDocument[]): ExtractionDocument[] {
  const criteria = new Set(
    ordered
      .filter((document) => document.qualificationCriteria === true)
      .slice(0, QUALIFICATION_CRITERIA_EXTRA),
  );
  const rest = new Set(
    ordered.filter((document) => !criteria.has(document)).slice(0, L3_MAX_DOCUMENTS),
  );
  return ordered.filter((document) => criteria.has(document) || rest.has(document));
}

export async function runExtraction(request: ExtractionRequest): Promise<ExtractionOutcome> {
  const requested = LAYER_ORDER.filter((layer) => request.layers.includes(layer));
  const referenceYear = request.referenceYear ?? null;
  const readable = capDocuments(orderDocuments(request.documents ?? []));
  const ledger = new ExtractionLedger(
    request.noticeBody,
    readable,
    { keys: request.seedKeys, ruleKeys: request.ruleSeedKeys },
    referenceYear,
  );
  const reports: LayerReport[] = [];
  const problems: string[] = [];

  const record = (layer: ExtractionLayer, result: LayerResult, started: number | null): void => {
    const measured =
      started === null || request.clock === undefined ? null : request.clock() - started;
    reports.push({
      layer,
      error: result.error,
      usage: { ...result.usage, durationMs: result.usage.durationMs ?? measured },
      notes: result.notes,
      proposals: result.requirements.length,
    });
    if (result.error !== null) {
      problems.push(`${layer}: ${result.error}`);
    }
  };
  const accept = (layer: ExtractionLayer, result: LayerResult): void => {
    ledger.acceptRequirements(layer, result.requirements);
    ledger.acceptExperts(layer, result.experts);
    ledger.acceptEvaluationCriteria(layer, result.evaluationCriteria);
    ledger.acceptRequiredDocuments(layer, result.requiredDocuments);
  };

  for (const layer of requested) {
    const started = request.clock?.() ?? null;
    if (layer === 'L1') {
      const result = runL1(request.noticeBody, referenceYear, ledger.establishedKeys('L1'));
      accept(layer, result);
      record(layer, result, started);
      continue;
    }
    const runner = request.runners?.[layer];
    if (runner === undefined) {
      problems.push(`${layer}: not available in this deployment`);
      continue;
    }
    const call = { layer, noticeBody: request.noticeBody, referenceYear };
    if (layer === 'L2') {
      const result = await guarded(runner, {
        ...call,
        document: null,
        excludeKeys: ledger.establishedKeys('L2'),
      });
      accept(layer, result);
      record(layer, result, started);
      continue;
    }
    // L3 reads documents one at a time, each told what the previous ones
    // established, so a bidding document restating the TOR's table is not
    // paid for twice — but never what the rules read from the notice: the
    // document's version of that criterion carries its joint-venture rule and
    // its alternatives, and replaces the rule's. A notice with nothing
    // readable records an empty pass.
    let combined = layerResult({ notes: { documents_read: readable.length } });
    for (const document of readable) {
      const result = await guarded(runner, {
        ...call,
        document,
        excludeKeys: ledger.establishedKeys('L3'),
      });
      const attributed = attribute(result, document.id);
      accept(layer, attributed);
      combined = mergeLayerResults(combined, attributed);
    }
    record(layer, combined, started);
  }

  const layersRun = reports.map((report) => report.layer);
  const error = problems.length === 0 ? null : problems.join('; ').slice(0, MAX_ERROR_CHARS);
  return {
    status: runStatus(problems.length > 0, ledger.isEmpty()),
    layersRequested: requested,
    layersRun,
    layerLabel: layerLabel(layersRun.length > 0 ? layersRun : requested),
    requirements: ledger.requirements,
    experts: ledger.experts,
    evaluationCriteria: ledger.evaluationCriteria,
    requiredDocuments: ledger.requiredDocuments,
    rejections: ledger.rejections,
    superseded: ledger.superseded,
    requoted: ledger.requoted,
    problems,
    error,
    layers: reports,
    models: distinct(reports.map((report) => report.usage.model)),
    promptVersions: distinct(reports.map((report) => report.usage.promptVersion)),
  };
}
