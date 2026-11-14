import { mirrorStatusSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import type { MirrorStateRow } from './mirror-status.repository.js';
import { toMirrorStatus } from './mirror-status.service.js';

const NOW = new Date('2026-10-25T10:00:00.000Z');

function row(overrides: Partial<MirrorStateRow> = {}): MirrorStateRow {
  return {
    id: 'ifi',
    cursor: 'sealed',
    cursorMode: 'shadow',
    appliedSeq: '1200',
    announcedSeq: '1250',
    announcedAt: NOW,
    caughtUpAt: new Date('2026-10-25T09:58:30.000Z'),
    seededAt: new Date('2026-10-18T00:00:00.000Z'),
    seedPhase: null,
    seedListCursor: null,
    seedHeadCursor: null,
    seedHeadSeq: null,
    seedSince: null,
    seedStartedAt: null,
    lastRunAt: new Date('2026-10-25T09:58:31.000Z'),
    lastRunStatus: 'caught_up',
    lastRunDurationMs: 840,
    lastRunEvents: 12,
    lastRunApplied: 0,
    lastRunCompared: 12,
    lastRunDiscrepancies: 2,
    lastRunError: null,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('toMirrorStatus', () => {
  it('reports the cursor, an upper bound of the lag, the last run and the open differences', () => {
    const status = toMirrorStatus(
      'shadow',
      row(),
      [{ entity: 'notice', field: 'title', count: 3 }],
      [
        {
          entity: 'notice',
          entityId: 'OP1',
          field: 'title',
          localValue: 'Old',
          feedValue: 'New',
          seq: '1199',
          lastSeenAt: NOW,
        },
      ],
      NOW,
    );
    expect(mirrorStatusSchema.parse(status)).toEqual(status);
    expect(status).toMatchObject({
      mode: 'shadow',
      cursorMode: 'shadow',
      appliedSeq: '1200',
      announcedSeq: '1250',
      lagSeconds: 90,
      seeding: null,
      lastRun: { status: 'caught_up', compared: 12, discrepancies: 2 },
      discrepancies: { total: 3, samples: [{ local: 'Old', feed: 'New' }] },
    });
  });

  it('shows a re-seed in progress and nothing invented before the first pull', () => {
    const seeding = toMirrorStatus(
      'write',
      row({ seedPhase: 'awards', seedStartedAt: NOW, seedSince: NOW, caughtUpAt: null }),
      [],
      [],
      NOW,
    );
    expect(seeding).toMatchObject({ seeding: { phase: 'awards' }, lagSeconds: null });
    const empty = toMirrorStatus('off', null, [], [], NOW);
    expect(empty).toMatchObject({ mode: 'off', cursorMode: null, lastRun: null, lagSeconds: null });
    expect(mirrorStatusSchema.parse(empty)).toEqual(empty);
  });
});
