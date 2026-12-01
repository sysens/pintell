import type { ExtractionLayer, ExtractionRunStatus, Grounding } from '@pintell/contracts';

import { isUsable } from '../grounding.js';
import { LAYER_ORDER } from './layers.js';

/**
 * "Already read" is a question about depth and about sources (legacy D22,
 * D65), asked in one place so the batch selection and the per-notice skip can
 * never disagree — a notice the batch keeps offering and the extractor keeps
 * skipping spends the whole batch limit on nothing.
 */

/** A past extraction run of one notice. */
export interface RunRecord {
  /** The run's layer label, "L1,L2". */
  readonly layers: string;
  readonly status: ExtractionRunStatus;
  readonly createdAt: Date;
  /**
   * Layers a completed run reported an error for — a `degraded` run whose L2
   * call broke off — read again on their own later. Absent: none.
   */
  readonly failedLayers?: readonly ExtractionLayer[] | undefined;
}

export interface ReadState {
  readonly requested: readonly ExtractionLayer[];
  readonly runs: readonly RunRecord[];
  /**
   * When the newest *usable* document reached the notice: the later of its
   * fetch and its link to the notice (the caller applies the same readability
   * test the harvester and L3 use), or null when it has none. A file fetched
   * long ago and linked today is new to the notice.
   */
  readonly latestDocumentAt: Date | null;
}

/**
 * Attempts at one layer before a notice stops being offered for it. A notice
 * that fails for a reason of its own would otherwise be retried by every
 * cycle, spending a metered request each time to fail identically; three is
 * enough to ride out a rate limit, a timeout or a key that arrived late.
 * Past the cap it takes `force` — a person deciding to spend again.
 */
export const MAX_ATTEMPTS = 3;

/**
 * A run that stored what it read: `ok`, or `degraded` — a layer failed but the
 * rest was written. A degraded run's failed layer is read again on its own
 * (`failedLayers`); the layers that succeeded are never paid for twice.
 */
export function isCompletedRun(status: ExtractionRunStatus): boolean {
  return status === 'ok' || status === 'degraded';
}

function ranLayer(run: RunRecord, layer: ExtractionLayer): boolean {
  return run.layers.split(',').includes(layer);
}

/** Whether the run stored what `layer` read: completed, and the layer itself did not fail. */
function readLayer(run: RunRecord, layer: ExtractionLayer): boolean {
  return isCompletedRun(run.status) && ranLayer(run, layer) && !run.failedLayers?.includes(layer);
}

function lastRead(state: ReadState, layer: ExtractionLayer): Date | null {
  let latest: Date | null = null;
  for (const run of state.runs) {
    if (readLayer(run, layer) && (latest === null || run.createdAt > latest)) {
      latest = run.createdAt;
    }
  }
  return latest;
}

/**
 * Whether `layer` still has to be read: never read, or — for L3 — a usable
 * document fetched or linked after it was. Measured on the legacy server (2026-08-14):
 * extraction ran on the sync while the harvester reached the Terms of
 * Reference minutes later, so every notice with a mirrored document had it
 * arrive after its run — five of five — and the corpus held 13 L3
 * requirements against 126 from L2. A document says nothing about whether L1
 * or L2 read the notice body.
 */
function isUnread(state: ReadState, layer: ExtractionLayer): boolean {
  const read = lastRead(state, layer);
  if (read === null) {
    return true;
  }
  return layer === 'L3' && state.latestDocumentAt !== null && state.latestDocumentAt > read;
}

/** Tries at `layer` since it was last read that did not read it (a failed run, or its own error). */
function attempts(state: ReadState, layer: ExtractionLayer): number {
  const since = lastRead(state, layer);
  return state.runs.filter(
    (run) =>
      ranLayer(run, layer) && !readLayer(run, layer) && (since === null || run.createdAt > since),
  ).length;
}

/** The requested layers still to read, and those that ran out of attempts. */
export interface LayerPlan {
  readonly unread: readonly ExtractionLayer[];
  readonly exhausted: readonly ExtractionLayer[];
}

/**
 * Attempts are counted per layer: failing three times at L1 must not stop the
 * notice from ever being read deeper, and an L2 call that broke off does not
 * make L3 — read in the same run — count as tried.
 */
export function layerPlan(state: ReadState): LayerPlan {
  const unread: ExtractionLayer[] = [];
  const exhausted: ExtractionLayer[] = [];
  for (const layer of LAYER_ORDER.filter((candidate) => state.requested.includes(candidate))) {
    if (isUnread(state, layer)) {
      (attempts(state, layer) >= MAX_ATTEMPTS ? exhausted : unread).push(layer);
    }
  }
  return { unread, exhausted };
}

/** Whether every requested layer has read every source the notice has now. */
export function isAlreadyRead(state: ReadState): boolean {
  const plan = layerPlan(state);
  return plan.unread.length === 0 && plan.exhausted.length === 0;
}

export type PendingDecision = 'read' | 'settled' | 'exhausted';

/**
 * Whether a batch should read this notice at this depth. `force` reads
 * regardless — the case a layer set cannot express: the same depth, read
 * again because the model or prompt changed.
 */
export function pendingDecision(state: ReadState, force = false): PendingDecision {
  if (force) {
    return 'read';
  }
  const plan = layerPlan(state);
  if (plan.unread.length > 0) {
    return 'read';
  }
  return plan.exhausted.length > 0 ? 'exhausted' : 'settled';
}

/** The layers a read of the notice runs: all requested when forced, else only those still unread. */
export function layersToRead(state: ReadState, force = false): ExtractionLayer[] {
  return force
    ? LAYER_ORDER.filter((layer) => state.requested.includes(layer))
    : [...layerPlan(state).unread];
}

/**
 * Keys already established for a notice, for a later phase to skip. A key
 * whose only rows failed grounding has not been established at all: skipping
 * it would leave the tender with an unverifiable claim and no second attempt
 * at a verifiable one.
 */
export function establishedKeys(
  rows: Iterable<{ readonly key: string; readonly grounding: Grounding }>,
): Set<string> {
  const keys = new Set<string>();
  for (const row of rows) {
    if (isUsable(row.grounding)) {
      keys.add(row.key);
    }
  }
  return keys;
}

/** Established keys split by how they were read: a rule-read key still lets a document be asked. */
export interface EstablishedSeeds {
  readonly keys: Set<string>;
  readonly ruleKeys: Set<string>;
}

export function establishedSeeds(
  rows: Iterable<{
    readonly key: string;
    readonly grounding: Grounding;
    readonly layer: ExtractionLayer;
  }>,
): EstablishedSeeds {
  const list = [...rows];
  const keys = establishedKeys(list.filter((row) => row.layer !== 'L1'));
  const ruleKeys = new Set(
    [...establishedKeys(list.filter((row) => row.layer === 'L1'))].filter((key) => !keys.has(key)),
  );
  return { keys, ruleKeys };
}
