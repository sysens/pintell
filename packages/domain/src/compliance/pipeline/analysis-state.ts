import type { ExtractionLayer, ExtractionState } from '@pintell/contracts';

import { isCompletedRun, pendingDecision, type RunRecord } from './already-read.js';
import { LAYER_ORDER } from './layers.js';

/**
 * Where a tender's on-request analysis stands, as the compliance page shows it.
 *
 * The analysis is the full read (`LAYER_ORDER`) of the tender, shared by every
 * organization: "done" is decided by `pendingDecision`, the very function the
 * worker applies before reading, so the page and the worker cannot disagree
 * about whether a request will be served.
 */

/** A request older than this with no run since is shown as failed, so it can be asked again. */
export const QUEUED_STALE_MS = 15 * 60_000;
/** A run still `running` after this has crashed mid-pass; legacy showed it as stalled. */
export const RUNNING_STALE_MS = 30 * 60_000;

export interface AnalysisInputs {
  /** The notice's public extraction runs, any status. */
  readonly runs: readonly RunRecord[];
  /** When the newest usable public document reached the notice (fetched, linked). */
  readonly latestDocumentAt: Date | null;
  /** The newest request of any organization for the notice. */
  readonly lastRequestAt: Date | null;
  readonly now: Date;
}

const MODEL_LAYERS: readonly ExtractionLayer[] = ['L2', 'L3'];

/** A run that asked the model; `read` also needs one of those layers to have succeeded. */
function readsWithModel(run: RunRecord, read = false): boolean {
  const ran = run.layers.split(',');
  return MODEL_LAYERS.some(
    (layer) => ran.includes(layer) && (!read || !run.failedLayers?.includes(layer)),
  );
}

/** A completed run read the tender with the model: the analysis exists, if perhaps not current. */
export function hasModelRead(runs: readonly RunRecord[]): boolean {
  return runs.some((run) => readsWithModel(run, true) && isCompletedRun(run.status));
}

function latestRun(runs: readonly RunRecord[]): RunRecord | null {
  let latest: RunRecord | null = null;
  for (const run of runs) {
    if (latest === null || run.createdAt > latest.createdAt) {
      latest = run;
    }
  }
  return latest;
}

export function analysisState(inputs: AnalysisInputs): ExtractionState {
  const { runs, now, lastRequestAt } = inputs;
  const latest = latestRun(runs);
  if (
    latest?.status === 'running' &&
    now.getTime() - latest.createdAt.getTime() < RUNNING_STALE_MS
  ) {
    return 'running';
  }
  const decision = pendingDecision({
    requested: LAYER_ORDER,
    runs,
    latestDocumentAt: inputs.latestDocumentAt,
  });
  if (decision === 'settled') {
    return 'done';
  }
  if (decision === 'exhausted') {
    // A layer that kept failing beside one that read: the analysis stands as far as it goes.
    return hasModelRead(runs) ? 'done' : 'failed';
  }
  const waiting =
    lastRequestAt !== null &&
    (latest === null || lastRequestAt > latest.createdAt) &&
    now.getTime() - lastRequestAt.getTime() < QUEUED_STALE_MS;
  if (waiting) {
    return 'queued';
  }
  // A new document is waiting to be read: the existing analysis still stands.
  if (hasModelRead(runs)) {
    return 'done';
  }
  const triedModel = runs.some((run) => readsWithModel(run));
  return triedModel || lastRequestAt !== null ? 'failed' : 'none';
}
