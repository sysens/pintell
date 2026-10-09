import { describe, expect, it } from 'vitest';

import { countedRun, type StoredExtractionRun } from './extraction-state.js';

const run = (overrides: Partial<StoredExtractionRun> = {}): StoredExtractionRun => ({
  noticeId: 'OP-1',
  layers: ['L1', 'L2', 'L3'],
  status: 'degraded',
  createdAt: new Date('2026-10-01T00:00:00.000Z'),
  failedLayers: ['L3'],
  ...overrides,
});

describe('countedRun', () => {
  it('counts a run nothing interrupted as it is', () => {
    const plain = run();
    expect(countedRun(plain, [])).toBe(plain);
  });

  it('drops a cut-off layer, so it is neither read nor tried, and keeps what the rest read', () => {
    expect(countedRun(run(), ['L3'])).toMatchObject({
      layers: ['L1', 'L2'],
      failedLayers: [],
      status: 'ok',
    });
  });

  it('keeps a real failure beside the cut-off one', () => {
    expect(countedRun(run({ failedLayers: ['L2', 'L3'] }), ['L3'])).toMatchObject({
      layers: ['L1', 'L2'],
      failedLayers: ['L2'],
      status: 'degraded',
    });
  });

  it('takes a rule pass that found nothing for read when only the cut went wrong', () => {
    expect(
      countedRun(run({ layers: ['L1', 'L2'], status: 'failed', failedLayers: ['L2'] }), ['L2']),
    ).toMatchObject({ layers: ['L1'], status: 'ok' });
  });

  it('leaves a run that was all interruption out of the history', () => {
    expect(countedRun(run({ layers: ['L3'], status: 'failed' }), ['L3'])).toBeNull();
  });
});
