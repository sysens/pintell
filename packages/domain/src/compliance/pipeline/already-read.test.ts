import type { ExtractionLayer, ExtractionRunStatus } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  establishedKeys,
  establishedSeeds,
  isAlreadyRead,
  isCompletedRun,
  layersToRead,
  MAX_ATTEMPTS,
  pendingDecision,
  type ReadState,
  type RunRecord,
} from './already-read.js';
import { selectDisplayRequirements, type StoredRequirementRow } from './display.js';
import { selectDisplayPositions } from './display-positions.js';

const DEEP: ExtractionLayer[] = ['L1', 'L2', 'L3'];
const at = (minute: number): Date => new Date(Date.UTC(2026, 7, 14, 11, minute));
const run = (layers: string, status: ExtractionRunStatus, minute = 0): RunRecord => ({
  layers,
  status,
  createdAt: at(minute),
});
const state = (
  requested: ExtractionLayer[],
  runs: RunRecord[],
  latestDocumentAt: Date | null = null,
): ReadState => ({
  requested,
  runs,
  latestDocumentAt,
});

describe('already read', () => {
  it('skips a notice already read successfully at this depth', () => {
    expect(isAlreadyRead(state(['L1'], [run('L1', 'ok')]))).toBe(true);
  });

  it('does not let a shallower run block a deeper read', () => {
    expect(isAlreadyRead(state(['L1', 'L2'], [run('L1', 'ok')]))).toBe(false);
    expect(pendingDecision(state(DEEP, [run('L1', 'ok')]))).toBe('read');
  });

  it('reads again once a missing layer is deployed, because the run recorded only what ran', () => {
    // Asked for L1,L2 while L2 was absent: the run is labelled "L1".
    expect(isAlreadyRead(state(['L1', 'L2'], [run('L1', 'ok')]))).toBe(false);
  });

  it('puts a notice back in the queue when a document arrives after its run', () => {
    const read = state(DEEP, [run('L1,L2,L3', 'ok', 1)], at(10));
    expect(isAlreadyRead(read)).toBe(false);
    expect(pendingDecision(read)).toBe('read');
  });

  it('settles a notice whose documents the run already saw', () => {
    expect(pendingDecision(state(DEEP, [run('L1,L2,L3', 'ok', 30)], at(10)))).toBe('settled');
  });

  it('does not requeue a run that never asked for L3 when a document arrives', () => {
    expect(pendingDecision(state(['L1'], [run('L1', 'ok', 1)], at(10)))).toBe('settled');
  });

  it('retries a failed run, up to the attempt cap', () => {
    expect(pendingDecision(state(DEEP, [run('L1,L2,L3', 'failed')]))).toBe('read');
    const failures = Array.from({ length: MAX_ATTEMPTS }, () => run('L1,L2,L3', 'failed'));
    expect(pendingDecision(state(DEEP, failures))).toBe('exhausted');
  });

  it('counts attempts per depth, so failing at L1 never stops a deeper read', () => {
    const failures = Array.from({ length: MAX_ATTEMPTS }, () => run('L1', 'failed'));
    expect(pendingDecision(state(['L1'], failures))).toBe('exhausted');
    expect(pendingDecision(state(DEEP, failures))).toBe('read');
  });

  it('reads past a settled state or the cap only when forced', () => {
    expect(pendingDecision(state(DEEP, [run('L1,L2,L3', 'ok')]), true)).toBe('read');
    const failures = Array.from({ length: MAX_ATTEMPTS }, () => run('L1,L2,L3', 'failed'));
    expect(pendingDecision(state(DEEP, failures), true)).toBe('read');
  });

  it('settles on one successful run whatever failed beside it', () => {
    const runs = [run('L1,L2,L3', 'ok', 30), run('L1,L2,L3', 'failed', 31)];
    expect(pendingDecision(state(DEEP, runs, at(5)))).toBe('settled');
  });

  it('treats only grounded rows as established for a later phase', () => {
    const rows = [
      { key: 'annual_turnover_avg', grounding: 'verified' as const },
      { key: 'liquid_assets', grounding: 'not_found' as const },
      { key: 'bid_security', grounding: 'unchecked' as const },
      { key: 'similar_contracts_count', grounding: 'value_mismatch' as const },
    ];
    expect(establishedKeys(rows)).toEqual(new Set(['annual_turnover_avg', 'bid_security']));
  });

  it('keeps rule-read keys apart, so a document is still asked for them', () => {
    const seeds = establishedSeeds([
      { key: 'annual_turnover_avg', grounding: 'verified', layer: 'L1' },
      { key: 'bid_security', grounding: 'verified', layer: 'L1' },
      { key: 'bid_security', grounding: 'verified', layer: 'L2' },
      { key: 'key_experts', grounding: 'verified', layer: 'L3' },
    ]);
    expect(seeds.keys).toEqual(new Set(['bid_security', 'key_experts']));
    expect(seeds.ruleKeys).toEqual(new Set(['annual_turnover_avg']));
  });

  it('lets a completed deeper pass cover a shallower request', () => {
    const state = (requested: ExtractionLayer[]): ReadState => ({
      requested,
      runs: [run('L1,L2,L3', 'degraded')],
      latestDocumentAt: null,
    });
    expect([isAlreadyRead(state(['L1'])), isAlreadyRead(state(['L1', 'L2']))]).toEqual([
      true,
      true,
    ]);
    expect(isAlreadyRead({ ...state(['L3']), runs: [run('L1,L2', 'ok')] })).toBe(false);
  });

  it('reads again only the layer a degraded pass lost, up to the attempt cap', () => {
    const lostL2 = (minute: number): RunRecord => ({
      ...run('L1,L2,L3', 'degraded', minute),
      failedLayers: ['L2'],
    });
    const once = state(DEEP, [lostL2(1)]);
    expect(pendingDecision(once)).toBe('read');
    expect(layersToRead(once)).toEqual(['L2']);
    // Read again and stored: settled, with L3 never paid for twice.
    expect(pendingDecision(state(DEEP, [lostL2(1), run('L2', 'ok', 20)]))).toBe('settled');
    const thrice = Array.from({ length: MAX_ATTEMPTS }, (_, minute) => lostL2(minute));
    expect(pendingDecision(state(DEEP, thrice))).toBe('exhausted');
  });

  it('reads only L3 again when a document arrives after the full read', () => {
    expect(layersToRead(state(DEEP, [run('L1,L2,L3', 'ok', 1)], at(10)))).toEqual(['L3']);
    expect(layersToRead(state(DEEP, [run('L1,L2,L3', 'ok', 1)], at(10)), true)).toEqual(DEEP);
  });

  it('counts a degraded pass as read: its rows were stored', () => {
    expect([isCompletedRun('ok'), isCompletedRun('degraded'), isCompletedRun('failed')]).toEqual([
      true,
      true,
      false,
    ]);
  });
});

describe('display selection', () => {
  const row = (
    fields: Partial<StoredRequirementRow> & { id: string },
  ): StoredRequirementRow & { id: string } => ({
    key: 'annual_turnover_avg',
    layer: 'L2',
    runCreatedAt: at(0),
    grounding: 'verified',
    importance: 'medium',
    isMandatory: true,
    expression: { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: 1 },
    ...fields,
  });

  it('prefers the document reading, then the newest run, then the deepest layer', () => {
    const selection = selectDisplayRequirements([
      row({ id: 'old', runCreatedAt: at(0) }),
      row({ id: 'new-l1', runCreatedAt: at(5), layer: 'L1' }),
      row({ id: 'new-l3', runCreatedAt: at(5), layer: 'L3' }),
    ]);
    expect(selection.rows.map((entry) => entry.id)).toEqual(['new-l3']);
    expect(selection.superseded).toBe(2);
  });

  it('withholds rows whose quote was not found and counts them', () => {
    const selection = selectDisplayRequirements([
      row({ id: 'ghost', grounding: 'not_found' }),
      row({ id: 'real' }),
    ]);
    expect(selection.rows.map((entry) => entry.id)).toEqual(['real']);
    expect([selection.notFound, selection.superseded]).toEqual([1, 0]);
  });

  it('lets an older document reading win over a newer reading of the notice', () => {
    const selection = selectDisplayRequirements([
      row({ id: 'tor', layer: 'L3', runCreatedAt: at(0) }),
      row({ id: 'rules', layer: 'L1', runCreatedAt: at(9) }),
    ]);
    expect(selection.rows.map((entry) => entry.id)).toEqual(['tor']);
  });

  it('keeps several criteria of one key from one reading, once per criterion', () => {
    const contracts = (value: number): StoredRequirementRow['expression'] => ({
      kind: 'count',
      entity: 'contracts',
      op: '>=',
      value,
    });
    const selection = selectDisplayRequirements([
      row({ id: 'roads', key: 'similar_contracts_count', expression: contracts(3), layer: 'L3' }),
      row({ id: 'bridges', key: 'similar_contracts_count', expression: contracts(2), layer: 'L3' }),
      row({ id: 'again', key: 'similar_contracts_count', expression: contracts(2), layer: 'L3' }),
      row({ id: 'notice', key: 'similar_contracts_count', expression: contracts(1), layer: 'L1' }),
    ]);
    expect(selection.rows.map((entry) => entry.id).sort()).toEqual(['bridges', 'roads']);
    expect(selection.superseded).toBe(2);
  });

  it('withholds and counts rows whose numbers were not in their quote', () => {
    const selection = selectDisplayRequirements([
      row({ id: 'drifted', grounding: 'value_mismatch' }),
      row({ id: 'real', key: 'liquid_assets' }),
    ]);
    expect(selection.rows.map((entry) => entry.id)).toEqual(['real']);
    expect([selection.notFound, selection.valueMismatch]).toEqual([0, 1]);
  });

  it('puts what decides the bid first, unjudged rows where their weight puts them', () => {
    const selection = selectDisplayRequirements([
      row({ id: 'a', key: 'a_preference', importance: 'low' }),
      row({ id: 'b', key: 'an_ordinary_one', importance: 'medium' }),
      row({ id: 'c', key: 'unjudged', importance: null }),
      row({ id: 'd', key: 'a_gate', importance: 'high' }),
      row({ id: 'e', key: 'optional_gate', importance: 'high', isMandatory: false }),
    ]);
    expect(selection.rows.map((entry) => entry.key)).toEqual([
      'a_gate',
      'optional_gate',
      'an_ordinary_one',
      'unjudged',
      'a_preference',
    ]);
  });

  it('collapses expert positions by title, never by role', () => {
    const position = {
      layer: 'L2' as const,
      runCreatedAt: at(0),
      grounding: 'verified' as const,
      isMandatory: true,
    };
    const selection = selectDisplayPositions([
      { ...position, title: 'Team Leader' },
      { ...position, title: ' team leader ', runCreatedAt: at(1) },
      { ...position, title: 'Social Specialist', isMandatory: false },
      { ...position, title: 'Environmental Specialist' },
    ]);
    expect(selection.rows.map((entry) => entry.title)).toEqual([
      'Environmental Specialist',
      ' team leader ',
      'Social Specialist',
    ]);
    expect(selection.superseded).toBe(1);
  });
});
