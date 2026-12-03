import { describe, expect, it } from 'vitest';

import { noticeBatches, RADAR_NOTICES_BATCH } from './radar-sweeps.handler.js';

describe('noticeBatches', () => {
  it('cuts notice ids into radar-notices payloads, in order, none over the limit', () => {
    const ids = Array.from({ length: 1_203 }, (_, index) => `OP${String(index).padStart(8, '0')}`);
    const batches = noticeBatches(ids);
    expect(batches.map((batch) => batch.length)).toEqual([500, 500, 203]);
    expect(batches.flat()).toEqual(ids);
    expect(Math.max(...batches.map((batch) => batch.length))).toBe(RADAR_NOTICES_BATCH);
  });

  it('queues nothing for nothing', () => {
    expect(noticeBatches([])).toEqual([]);
  });
});
