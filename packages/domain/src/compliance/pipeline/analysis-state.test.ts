import { describe, expect, it } from 'vitest';

import type { RunRecord } from './already-read.js';
import {
  analysisState,
  hasModelRead,
  QUEUED_STALE_MS,
  RUNNING_STALE_MS,
} from './analysis-state.js';

const NOW = new Date('2026-10-05T12:00:00Z');
const ago = (ms: number): Date => new Date(NOW.getTime() - ms);
const MINUTE = 60_000;

function run(layers: string, status: RunRecord['status'], minutesAgo: number): RunRecord {
  return { layers, status, createdAt: ago(minutesAgo * MINUTE) };
}

function state(
  runs: readonly RunRecord[],
  options: { request?: number; document?: number } = {},
): ReturnType<typeof analysisState> {
  return analysisState({
    runs,
    latestDocumentAt: options.document === undefined ? null : ago(options.document * MINUTE),
    lastRequestAt: options.request === undefined ? null : ago(options.request * MINUTE),
    now: NOW,
  });
}

describe('analysisState', () => {
  it('is none for a tender only the free rules have read, and nobody asked about', () => {
    expect(state([])).toBe('none');
    expect(state([run('L1', 'ok', 60)])).toBe('none');
  });

  it('is queued from the request until a run starts, then running', () => {
    expect(state([run('L1', 'ok', 60)], { request: 1 })).toBe('queued');
    expect(state([run('L1', 'ok', 60), run('L1,L2,L3', 'running', 0)], { request: 1 })).toBe(
      'running',
    );
  });

  it('is done once a full read covers every document, for the next organization too', () => {
    const read = [run('L1', 'ok', 60), run('L1,L2,L3', 'ok', 5)];
    expect(state(read, { request: 10, document: 30 })).toBe('done');
    // Another organization asks later: the shared read already answers it.
    expect(state(read, { request: 0, document: 30 })).toBe('done');
  });

  it('keeps an existing read on screen while a newer document waits to be read', () => {
    expect(state([run('L1,L2,L3', 'ok', 60)], { request: 120, document: 10 })).toBe('done');
    expect(state([run('L1,L2,L3', 'degraded', 60)], { document: 10 })).toBe('done');
  });

  it('fails a request no run picked up, and a read that failed every attempt', () => {
    expect(state([], { request: QUEUED_STALE_MS / MINUTE + 1 })).toBe('failed');
    expect(state([run('L1,L2,L3', 'failed', 3)], { request: 5 })).toBe('failed');
    const exhausted = [1, 2, 3].map((minutes) => run('L1,L2,L3', 'failed', minutes));
    expect(state(exhausted, { request: 0 })).toBe('failed');
  });

  it('treats a run stuck in running as crashed', () => {
    const stuck = run('L1,L2,L3', 'running', RUNNING_STALE_MS / MINUTE + 1);
    expect(state([stuck], { request: 60 })).toBe('failed');
  });

  it('knows a model read from a rule-only or failed one', () => {
    expect(hasModelRead([run('L1', 'ok', 1), run('L1,L2', 'failed', 1)])).toBe(false);
    expect(hasModelRead([run('L1,L2', 'degraded', 1)])).toBe(true);
    const lostL2 = { ...run('L1,L2', 'degraded', 1), failedLayers: ['L2' as const] };
    expect(hasModelRead([lostL2])).toBe(false);
  });

  it('shows a read that kept losing L2 but read the documents as done, not failed', () => {
    const runs = [1, 2, 3].map((minutes) => ({
      ...run('L1,L2,L3', 'degraded', minutes),
      failedLayers: ['L2' as const],
    }));
    expect(state(runs)).toBe('done');
  });
});
