import type { ExtractionLayer, ExtractionRunStatus, Grounding } from '@pintell/contracts';

import { isUsable } from '../grounding.js';
import { layerLabel } from './layers.js';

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
}

export interface ReadState {
  readonly requested: readonly ExtractionLayer[];
  readonly runs: readonly RunRecord[];
  /**
   * When the newest *usable* document linked to the notice was fetched (the
   * caller applies the same readability test the harvester and L3 use), or
   * null when it has none.
   */
  readonly latestDocumentAt: Date | null;
}

/**
 * Attempts at one layer set before a notice stops being offered. A notice
 * that fails for a reason of its own would otherwise be retried by every
 * cycle, spending a metered request each time to fail identically; three is
 * enough to ride out a rate limit, a timeout or a key that arrived late.
 * Past the cap it takes `force` — a person deciding to spend again.
 */
export const MAX_ATTEMPTS = 3;

/**
 * A run that stored what it read: `ok`, or `degraded` — a layer failed but the
 * rest was written. Retrying a degraded pass would pay again for every layer
 * that succeeded; the sweep reads it again only when a new source arrives.
 */
export function isCompletedRun(status: ExtractionRunStatus): boolean {
  return status === 'ok' || status === 'degraded';
}

/** Whether a run read at least the requested layers: a deeper pass covers a shallower one. */
function covers(runLayers: string, requested: readonly ExtractionLayer[]): boolean {
  const read = new Set(runLayers.split(','));
  return requested.length > 0 && requested.every((layer) => read.has(layer));
}

function latestOk(state: ReadState): Date | null {
  let latest: Date | null = null;
  for (const run of state.runs) {
    if (
      covers(run.layers, state.requested) &&
      isCompletedRun(run.status) &&
      (latest === null || run.createdAt > latest)
    ) {
      latest = run.createdAt;
    }
  }
  return latest;
}

/**
 * A document fetched after the last successful run is a source that run was
 * never shown. Measured on the legacy server (2026-08-14): extraction ran on
 * the sync while the harvester reached the Terms of Reference minutes later,
 * so every notice with a mirrored document had it arrive after its run — five
 * of five — and the corpus held 13 L3 requirements against 126 from L2.
 * Documents only matter when L3 was asked for: a mirrored TOR says nothing
 * about whether L1 read the notice body.
 */
function hasUnreadSources(state: ReadState, latest: Date): boolean {
  return (
    state.requested.includes('L3') &&
    state.latestDocumentAt !== null &&
    state.latestDocumentAt > latest
  );
}

/** Whether a successful run at this depth has already seen every source the notice has now. */
export function isAlreadyRead(state: ReadState): boolean {
  const latest = latestOk(state);
  return latest !== null && !hasUnreadSources(state, latest);
}

export type PendingDecision = 'read' | 'settled' | 'exhausted';

/**
 * Whether a batch should read this notice at this depth. Attempts are counted
 * per layer set: failing three times at L1 must not stop the notice from ever
 * being read deeper. `force` reads regardless — the case a layer set cannot
 * express: the same depth, read again because the model or prompt changed.
 */
export function pendingDecision(state: ReadState, force = false): PendingDecision {
  if (force) {
    return 'read';
  }
  if (isAlreadyRead(state)) {
    return 'settled';
  }
  const label = layerLabel(state.requested);
  const attempts = state.runs.filter((run) => run.layers === label).length;
  return attempts >= MAX_ATTEMPTS ? 'exhausted' : 'read';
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
